// Knowledge tools: the official Runpod plugin's skills, reference docs, golden
// paths and concept graph, served from the @runpod/plugin-knowledge bundle so an
// agent without the plugin installed can read them. Read-only and offline:
// nothing here calls the Runpod API.

import {
  loadKnowledge,
  type Concept,
  type Guide,
  type Rule,
} from '@runpod/plugin-knowledge';
import type { CuratedTool } from '../types.js';
import { listPaginationProperties, pageInMemory } from '../pagination.js';
import { bundledRead } from './annotations.js';
import { badRequest, ok } from './util.js';

const knowledge = loadKnowledge();

/** Map a renamed guide's old id (for example "pod-doctor") to its current id. */
export const resolveGuideId = (id: string): string =>
  knowledge.aliases?.[id] ?? id;

// A withdrawn rule stays in the pinned bundle until the knowledge release that
// deletes it ships in this package. Until then the hosted server lists it in
// KNOWLEDGE_HIDDEN_RULES (comma-separated rule ids) to keep it out of answers.
const hiddenRules = new Set(
  (process.env.KNOWLEDGE_HIDDEN_RULES ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
);
const concepts: Concept[] = knowledge.concepts.map((concept) => ({
  ...concept,
  rules: concept.rules.filter((rule) => !hiddenRules.has(rule.id)),
}));
// An id the bundle does not hold hides nothing: a typo, or a rule a later
// knowledge release already deleted.
for (const id of hiddenRules) {
  if (
    !knowledge.concepts.some((concept) =>
      concept.rules.some((rule) => rule.id === id)
    )
  ) {
    console.warn('knowledge_hidden_rule_unknown', {
      id,
      plugin_version: knowledge.version,
    });
  }
}
/** Rule ids with the hidden ones left out, for the places a rule is cited. */
const visibleRuleIds = (ids: string[]): string[] =>
  ids.filter((id) => !hiddenRules.has(id));

const GUIDE_KINDS = ['skill', 'reference', 'golden-path'] as const;
const STOPWORDS = new Set(
  'a an and are as at be by can do does for from how i in is it my of on or the to what when why with you your'.split(
    ' '
  )
);

/** Drop a simple English plural, so "pods" matches "pod" and "policies" "policy". */
const singular = (word: string): string => {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) {
    return word.slice(0, -1);
  }
  return word;
};

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOPWORDS.has(word))
    .map(singular);

/** Levenshtein distance, giving up once it passes max. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    if (Math.min(...current) > max) return max + 1;
    previous = current;
  }
  return previous[b.length];
}

/** Typos tolerated in a word or name: none under 4 letters, two from 8. */
const typoBudget = (text: string): number =>
  text.length >= 8 ? 2 : text.length >= 4 ? 1 : 0;

/** A search term five letters or longer also matches a word one typo away. */
const oneTypo = (word: string, term: string): boolean =>
  term.length >= 5 && editDistance(word, term, 1) <= 1;

/** A search term matches a word it starts, or one typo away from it. */
const termMatches = (word: string, term: string): boolean =>
  word.startsWith(term) || oneTypo(word, term);

/** A search term matches a concept name word exactly, or one typo away. */
const nameMatches = (name: string, term: string): boolean =>
  name === term || oneTypo(name, term);

const guideSummary = ({
  id,
  kind,
  title,
  description,
  lanes,
  mcp,
  needs_shell,
  concepts,
}: Guide): Pick<
  Guide,
  | 'id'
  | 'kind'
  | 'title'
  | 'description'
  | 'lanes'
  | 'mcp'
  | 'needs_shell'
  | 'concepts'
> => ({
  id,
  kind,
  title,
  description,
  lanes,
  mcp,
  needs_shell,
  concepts,
});

/** Guides linked to a concept, split into golden-path examples and docs. */
function linkedGuides(conceptId: string): {
  examples: { id: string; title: string; mcp: Guide['mcp'] }[];
  docs: { id: string; title: string; rules?: string[] }[];
} {
  const byId = new Map(knowledge.guides.map((guide) => [guide.id, guide]));
  const seen = new Set<string>();
  const examples: { id: string; title: string; mcp: Guide['mcp'] }[] = [];
  const docs: { id: string; title: string; rules?: string[] }[] = [];
  for (const link of knowledge.links) {
    if (link.to !== conceptId || seen.has(link.from)) continue;
    seen.add(link.from);
    const guide = byId.get(link.from);
    if (!guide) continue;
    const rules = link.rules && visibleRuleIds(link.rules);
    if (guide.kind === 'golden-path') {
      examples.push({ id: guide.id, title: guide.title, mcp: guide.mcp });
    } else {
      docs.push({
        id: guide.id,
        title: guide.title,
        ...(rules?.length ? { rules } : {}),
      });
    }
  }
  return { examples, docs };
}

/** Concept ids by lower-cased id, name and alias. */
const conceptIndex = new Map<string, Concept>();
for (const concept of concepts) {
  for (const key of [concept.id, concept.name, ...concept.aliases]) {
    if (!conceptIndex.has(key.toLowerCase())) {
      conceptIndex.set(key.toLowerCase(), concept);
    }
  }
}
/** The same keys, lower-cased with plurals dropped: "Instant Clusters" -> "instant cluster". */
const conceptKey = (text: string): string =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular)
    .join(' ');
const conceptKeyIndex = new Map<string, Concept>();
for (const [key, concept] of conceptIndex) {
  if (!conceptKeyIndex.has(conceptKey(key))) {
    conceptKeyIndex.set(conceptKey(key), concept);
  }
}

/**
 * Resolve a concept reference: exact id, name or alias first, then with
 * plurals dropped, then the one key within typo range. `matchedAs` is set
 * when the match was not exact.
 */
function resolveConcept(
  input: string
): { concept: Concept; matchedAs?: string } | undefined {
  const exact = conceptIndex.get(input.trim().toLowerCase());
  if (exact) return { concept: exact };
  const key = conceptKey(input);
  const plural = conceptKeyIndex.get(key);
  if (plural) return { concept: plural, matchedAs: key };
  const budget = typoBudget(key);
  let best: { concept: Concept; key: string; distance: number } | undefined;
  let tied = false;
  for (const [candidate, concept] of conceptKeyIndex) {
    const distance = editDistance(key, candidate, budget);
    if (distance > budget) continue;
    if (!best || distance < best.distance) {
      best = { concept, key: candidate, distance };
      tied = false;
    } else if (distance === best.distance && concept.id !== best.concept.id) {
      tied = true;
    }
  }
  return best && !tied
    ? { concept: best.concept, matchedAs: best.key }
    : undefined;
}

const ruleIndex = new Map<string, { rule: Rule; concept: Concept }>();
for (const concept of concepts) {
  for (const rule of concept.rules) ruleIndex.set(rule.id, { rule, concept });
}

const source = {
  plugin_version: knowledge.version,
  plugin_commit: knowledge.commit,
};

export const listGuides: CuratedTool = {
  name: 'list-guides',
  title: 'List guides',
  annotations: bundledRead,
  recordedArguments: ['kind', 'query', 'concept'],
  description:
    'List the official Runpod guides: skills (how to work with each tool), reference docs (how Runpod works), and golden paths (live-verified end-to-end walkthroughs such as a dev pod, a Whisper endpoint or a fine-tune-to-serverless pipeline). Read one with read-guide. For a golden path, mcp says whether an agent with only these MCP tools can finish it: full (follow it with tool calls), partial (use it for the plan and facts; name the step the user must run in a terminal), none (reference only). Skills and reference docs have mcp null. concepts lists the concept ids it works with (see lookup-concept). Filter with kind, query or concept.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: {
        type: 'string',
        enum: [...GUIDE_KINDS],
        description: 'Only this kind of guide.',
      },
      query: {
        type: 'string',
        description: 'Words to match against the id, title and description.',
      },
      concept: {
        type: 'string',
        description:
          'Only guides linked to this concept id, for example "network-volume".',
      },
      ...listPaginationProperties(),
    },
    additionalProperties: false,
  },
  handler: async (_ctx, args) => {
    const kind = args.kind as Guide['kind'] | undefined;
    const terms = words(String(args.query ?? ''));
    const concept = args.concept ? String(args.concept).trim() : undefined;
    const guides = knowledge.guides
      .filter((guide) => !kind || guide.kind === kind)
      .filter((guide) => !concept || guide.concepts.includes(concept))
      .filter((guide) => {
        if (!terms.length) return true;
        const haystack =
          `${guide.id} ${guide.title} ${guide.description}`.toLowerCase();
        return terms.some((term) => haystack.includes(term));
      })
      .map(guideSummary);
    const listed = pageInMemory(
      'list-guides',
      guides,
      args,
      (page, pagination) => ({ ...source, guides: page, pagination })
    );
    return listed.ok ? ok(listed.payload) : listed;
  },
};

export const readGuide: CuratedTool = {
  name: 'read-guide',
  title: 'Read guide',
  annotations: bundledRead,
  recordedArguments: ['id'],
  recordedGuideKind: (args) =>
    knowledge.guides.find(
      (guide) => guide.id === resolveGuideId(String(args.id).trim())
    )?.kind,
  description:
    'Read one official Runpod guide in full, by the id list-guides returns (for example "runpod-usage/storage" or "golden-path/06-dev-pod").',
  inputSchema: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'The guide id from list-guides.' },
    },
    required: ['id'],
    additionalProperties: false,
  },
  handler: async (_ctx, args) => {
    const id = String(args.id).trim();
    const guide = knowledge.guides.find(
      (candidate) => candidate.id === resolveGuideId(id)
    );
    if (!guide) {
      const close = knowledge.guides
        .filter(
          (candidate) => candidate.id.includes(id) || id.includes(candidate.id)
        )
        .map((candidate) => candidate.id);
      return {
        ok: false,
        status: 404,
        payload: {
          error: `No guide with id "${id}".`,
          hint: close.length
            ? `Did you mean: ${close.join(', ')}?`
            : 'Call list-guides for the ids.',
        },
      };
    }
    return ok({
      ...source,
      ...guideSummary(guide),
      parent: guide.parent,
      path: guide.path,
      body: guide.body,
    });
  },
};

export const lookupConcept: CuratedTool = {
  name: 'lookup-concept',
  title: 'Look up a concept',
  directoryDescription:
    'Look up one Runpod concept (Pod, network volume, machine, worker, template and so on) by id, name or alias; case, plurals and small typos are tolerated, and matched_as shows the key used when the match was not exact. Returns its summary, fields, states, relations and rules, each rule with its public source, plus the concepts that point at it. Answers exact questions such as whether a volume disk is tied to one machine.',
  annotations: bundledRead,
  recordedArguments: ['concept'],
  description:
    'Look up one Runpod concept (pod, network volume, machine, worker, template, …) by id, name or alias; case, plurals and small typos are tolerated, and `matched_as` shows the key used when the match was not exact. Returns its summary, fields, states, relations and rules, each rule with the public source it comes from, the concepts that point at it, and the linked guides: examples (golden paths that use it, with their mcp level) and docs (skills and reference docs that explain it). Use it for exact facts, for example "is a volume disk tied to one machine" or "what happens to a stopped pod\'s GPU".',
  inputSchema: {
    type: 'object',
    properties: {
      concept: {
        type: 'string',
        description:
          'An id, name or alias, such as "pod", "Network volume" or "volume disk".',
      },
    },
    required: ['concept'],
    additionalProperties: false,
  },
  handler: async (_ctx, args) => {
    const resolved = resolveConcept(String(args.concept));
    if (!resolved) {
      const ref = conceptKey(String(args.concept));
      const close = [...conceptKeyIndex.keys()]
        .filter(
          (key) =>
            key.includes(ref) ||
            editDistance(key, ref, typoBudget(ref) + 1) <= typoBudget(ref) + 1
        )
        .slice(0, 10);
      return {
        ok: false,
        status: 404,
        payload: {
          error: `No concept matches "${args.concept}".`,
          hint: close.length
            ? `Close matches: ${close.join(', ')}.`
            : 'Try search-concepts with a few words instead.',
        },
      };
    }
    const { concept, matchedAs } = resolved;
    const pointedAtBy = concepts.flatMap((other) => [
      ...(other.is_a === concept.id
        ? [{ concept: other.id, type: 'is_a' }]
        : []),
      ...(other.part_of === concept.id
        ? [{ concept: other.id, type: 'part_of' }]
        : []),
      ...other.relations
        .filter((relation) => relation.target === concept.id)
        .map((relation) => ({ concept: other.id, type: relation.type })),
    ]);
    const linkedRules = [...new Set(concept.rules.flatMap((rule) => rule.see))]
      .map((id) => ruleIndex.get(id))
      .filter((entry) => entry !== undefined)
      .map(({ rule, concept: owner }) => ({
        concept: owner.id,
        id: rule.id,
        statement: rule.statement.trim(),
      }));
    return ok({
      ...source,
      ...(matchedAs ? { matched_as: matchedAs } : {}),
      ...concept,
      steps: concept.steps.map((step) => ({
        ...step,
        rules: visibleRuleIds(step.rules),
      })),
      rules: concept.rules.map((rule) => ({
        ...rule,
        see: visibleRuleIds(rule.see),
      })),
      pointed_at_by: pointedAtBy,
      linked_rules: linkedRules,
      ...linkedGuides(concept.id),
    });
  },
};

export const searchConcepts: CuratedTool = {
  name: 'search-concepts',
  title: 'Search concepts',
  directoryDescription:
    'Search the rules of the Runpod concept graph by words, for example "restart stopped pod no gpu" or "network volume data center". Returns the best-matching rules with their concept and public evidence.',
  annotations: bundledRead,
  recordedArguments: ['query', 'limit'],
  description:
    'Search the rules of the Runpod concept graph by words, for example "restart stopped pod no gpu" or "network volume data center". Returns the best-matching rules with their concept and public evidence. Follow up with lookup-concept for the full concept.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'A few words describing the question.',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: 25,
        description: 'Most rules to return. Default 8.',
      },
    },
    required: ['query'],
    additionalProperties: false,
  },
  handler: async (_ctx, args) => {
    const terms = words(String(args.query));
    if (!terms.length) return badRequest('query needs at least one word.');
    const limit = Math.min(Math.max(Number(args.limit) || 8, 1), 25);
    const hits = [...ruleIndex.values()]
      .map(({ rule, concept }) => {
        const statement = words(rule.statement);
        const names = words(
          [concept.id, concept.name, ...concept.aliases].join(' ')
        );
        const ruleId = words(rule.id);
        // Statement matches count once per occurrence; concept names weigh more,
        // since a question usually names the thing it is about.
        const score = terms.reduce(
          (total, term) =>
            total +
            statement.filter((word) => termMatches(word, term)).length +
            (names.some((name) => nameMatches(name, term)) ? 3 : 0) +
            (ruleId.includes(term) ? 1 : 0),
          0
        );
        const matched = terms.filter(
          (term) =>
            statement.some((word) => termMatches(word, term)) ||
            names.some((name) => nameMatches(name, term))
        ).length;
        return { rule, concept, score: score * matched };
      })
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ rule, concept }) => ({
        concept: concept.id,
        concept_name: concept.name,
        id: rule.id,
        statement: rule.statement.trim(),
        status: rule.status,
        conflict: rule.conflict,
        evidence: rule.evidence,
      }));
    return ok({ ...source, count: hits.length, rules: hits });
  },
};

export const knowledgeTools: CuratedTool[] = [
  listGuides,
  readGuide,
  lookupConcept,
  searchConcepts,
];

/** The plugin guides as MCP resources, for clients that read resources. */
export const GUIDE_URI_PREFIX = 'runpod://guides/';
export const guideResources = knowledge.guides.map((guide) => ({
  uri: `${GUIDE_URI_PREFIX}${guide.id}`,
  name: guide.id,
  title: guide.title,
  description: guide.description,
  mimeType: 'text/markdown',
  text: guide.body,
}));

/** The guide resource for a uri, following a renamed guide's old id. */
export const findGuideResource = (
  resources: typeof guideResources,
  uri: string
): (typeof guideResources)[number] | undefined => {
  const id = uri.startsWith(GUIDE_URI_PREFIX)
    ? resolveGuideId(uri.slice(GUIDE_URI_PREFIX.length))
    : undefined;
  return resources.find(
    (resource) => resource.uri === uri || resource.uri === GUIDE_URI_PREFIX + id
  );
};
