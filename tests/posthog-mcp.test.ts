import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { instrument } from '@posthog/mcp';

import {
  ALLOWED_EVENTS,
  LOOP_BLOCKED_EVENT,
  filterEvent,
  instrumentOptions,
  posthogMcpEnabled,
  type PostHogMcpEvent,
} from '#src/specgen/posthog-mcp';
import {
  createSpecgenServer,
  recordedArgumentsFor,
  type ToolOutcome,
} from '#src/specgen/server';
import { createToolContext } from '#src/specgen/context';
import { SURFACE_VERSION } from '#src/specgen/analytics';

const input = {
  profile: 'default' as const,
  recordedArguments: recordedArgumentsFor,
};

const event = (
  name: string,
  properties: Record<string, unknown>
): PostHogMcpEvent => ({
  event: name,
  distinct_id: 'a:0123456789abcdef',
  properties,
});

describe('posthogMcpEnabled', () => {
  it('is on exactly when the usage analytics key is set', () => {
    assert.equal(posthogMcpEnabled({}), false);
    assert.equal(posthogMcpEnabled({ POSTHOG_API_KEY: '' }), false);
    assert.equal(posthogMcpEnabled({ POSTHOG_API_KEY: 'phc_x' }), true);
  });
});

describe('filterEvent', () => {
  it('drops every event outside the allowlist', () => {
    for (const name of [
      '$exception',
      '$mcp_initialize',
      '$mcp_tools_list',
      '$mcp_missing_capability',
      '$mcp_feedback',
      '$mcp_prompt_get',
      'custom',
    ]) {
      assert.equal(filterEvent(event(name, {}), input), null, name);
    }
    for (const name of ALLOWED_EVENTS) {
      assert.ok(filterEvent(event(name, {}), input), name);
    }
  });

  it('never sends arguments, results, error text, intent, model, IP or person data', () => {
    const out = filterEvent(
      event('$mcp_tool_call', {
        $mcp_tool_name: 'list-pods',
        $mcp_parameters: { name: 'my-pod', cursor: 'abc' },
        $mcp_response: { pods: [{ id: 'p1' }] },
        $mcp_error_message: 'upstream said something private',
        $mcp_intent: 'deploying a model for acme corp',
        $mcp_intent_source: 'context_parameter',
        $mcp_llm_model: 'model-x',
        $mcp_conversation_id: 'conv_1',
        $mcp_tool_description: 'long text',
        $ip: '203.0.113.9',
        $set: { email: 'a@b.c' },
        $groups: { organization: 'o1' },
        $exception_list: [{}],
        $mcp_duration_ms: 12,
        $mcp_is_error: false,
        $mcp_input_keys: ['name', 'cursor'],
      }),
      input
    );
    assert.ok(out);
    assert.deepEqual(Object.keys(out.properties).sort(), [
      '$mcp_duration_ms',
      '$mcp_input_keys',
      '$mcp_is_error',
      '$mcp_tool_name',
      '$process_person_profile',
      'profile',
      'surface_version',
      'transport',
    ]);
    assert.equal(out.properties.$process_person_profile, false);
    assert.equal(out.options?.process_person_profile, false);
  });

  it('keeps only the argument values a tool allowlists', () => {
    const out = filterEvent(
      event('$mcp_tool_call', {
        $mcp_tool_name: 'read-guide',
        $mcp_parameters: { id: 'runpod-pod-doctor', other: 'x' },
      }),
      input
    );
    assert.equal(out?.properties.arg_id, 'runpod-pod-doctor');
    assert.equal(out?.properties.arg_other, undefined);
    const search = filterEvent(
      event('$mcp_tool_call', {
        $mcp_tool_name: 'search-docs',
        $mcp_parameters: { query: 'my private question', limit: 5 },
      }),
      input
    );
    assert.equal(search?.properties.arg_limit, '5');
    assert.equal(search?.properties.arg_query, undefined);
  });

  it('bounds the user agent, error type and resource URI', () => {
    const out = filterEvent(
      event('$mcp_resource_read', {
        $mcp_client_user_agent: 'claude-code/2.0 (secret stuff; x)',
        $mcp_error_type: 'Some message with spaces',
        $mcp_resource_name: 'file:///etc/passwd',
      }),
      input
    );
    assert.equal(
      out?.properties.$mcp_client_user_agent,
      'claude-code_2.0__secret_stuff__x_'
    );
    assert.equal(out?.properties.$mcp_error_type, 'other');
    assert.equal(out?.properties.$mcp_resource_name, 'unknown');
    const guide = filterEvent(
      event('$mcp_resource_read', {
        $mcp_resource_name: 'runpod://guides/runpod-mcp',
      }),
      input
    );
    assert.equal(
      guide?.properties.$mcp_resource_name,
      'runpod://guides/runpod-mcp'
    );
  });
});

// A posthog-node stand-in that records what instrument() would send.
function fakePostHog() {
  const sent: PostHogMcpEvent[] = [];
  const client = {
    capture: (e: PostHogMcpEvent) => {
      sent.push(e);
    },
    captureImmediate: async (e: PostHogMcpEvent) => {
      sent.push(e);
    },
    flush: async () => {},
    shutdown: async () => {},
    on: () => () => {},
  };
  return { client, sent };
}

async function connect(
  profile: 'default' | 'directory',
  instrumented: boolean
) {
  const outcomes = new Map<string | number, ToolOutcome>();
  const server = createSpecgenServer(
    createToolContext({
      apiKey: 'rpa_test',
      tracking: { transport: 'http', serverVersion: 't' },
    }),
    't',
    {
      profile,
      onToolOutcome: (id: string | number, outcome: ToolOutcome) =>
        outcomes.set(id, outcome),
    }
  );
  const fake = fakePostHog();
  const analytics = instrumented
    ? instrument(
        server,
        fake.client as never,
        instrumentOptions({
          ...input,
          profile,
          callerId: 'a:0123456789abcdef',
          toolOutcome: (id) => outcomes.get(id),
        }) as never
      )
    : undefined;
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'probe', version: '0' });
  await client.connect(clientSide);
  return { client, analytics, sent: fake.sent, close: () => client.close() };
}

describe('instrumented server', () => {
  for (const profile of ['default', 'directory'] as const) {
    it(`${profile}: tools/list and a tool result are unchanged, and every event passes the filter`, async () => {
      const plain = await connect(profile, false);
      const wrapped = await connect(profile, true);
      try {
        const [a, b] = await Promise.all([
          plain.client.listTools(),
          wrapped.client.listTools(),
        ]);
        assert.deepEqual(b, a);
        for (const tool of b.tools) {
          const props = Object.keys(
            (tool.inputSchema as { properties?: object }).properties ?? {}
          );
          for (const injected of ['context', 'llm_model', 'conversation_id']) {
            assert.ok(
              !props.includes(injected),
              `${tool.name} has ${injected}`
            );
          }
          assert.notEqual(tool.name, 'get_more_tools');
          assert.notEqual(tool.name, 'send_feedback');
        }
        const name = profile === 'default' ? 'list-guides' : b.tools[0].name;
        if (profile === 'default') {
          const [ra, rb] = await Promise.all([
            plain.client.callTool({ name, arguments: {} }),
            wrapped.client.callTool({ name, arguments: {} }),
          ]);
          assert.deepEqual(rb, ra);
        }
        await wrapped.analytics?.flush();
        // Only calls and reads are tracked: the directory branch lists tools
        // and calls none, so it sends nothing.
        assert.equal(
          wrapped.sent.length > 0,
          profile === 'default',
          'captured events'
        );
        for (const e of wrapped.sent) {
          assert.notEqual(e.event, '$mcp_initialize');
          assert.notEqual(e.event, '$mcp_tools_list');
          assert.ok(ALLOWED_EVENTS.has(e.event), e.event);
          for (const key of Object.keys(e.properties)) {
            assert.ok(
              !/parameters|response|error_message|intent|llm_model|conversation|^\$ip$|^\$set|exception/.test(
                key
              ),
              `${e.event} carries ${key}`
            );
          }
          assert.equal(
            (e as { distinctId?: string }).distinctId ?? e.distinct_id,
            'a:0123456789abcdef'
          );
          assert.equal(e.properties.profile, profile);
        }
      } finally {
        await Promise.all([plain.close(), wrapped.close()]);
      }
    });
  }
});

describe('tool outcome on the SDK event', () => {
  it('keeps the HTTP status and failure category, bounded', () => {
    const out = filterEvent(
      event('$mcp_tool_call', {
        $mcp_tool_name: 'get-pod',
        status: 404,
        error_class: 'not_found',
        blocked_by: 'not_found_loop',
      }),
      input
    );
    assert.equal(out?.properties.status, 404);
    assert.equal(out?.properties.error_class, 'not_found');
    assert.equal(out?.properties.blocked_by, 'not_found_loop');
    const bad = filterEvent(
      event('$mcp_tool_call', {
        status: 'oops',
        error_class: 'Free text from upstream',
        blocked_by: 'Some Reason!',
      }),
      input
    );
    assert.equal(bad?.properties.status, undefined);
    assert.equal(bad?.properties.error_class, 'other');
    assert.equal(bad?.properties.blocked_by, undefined);
  });

  it('records no argument values on the directory profile', () => {
    const out = filterEvent(
      event('$mcp_tool_call', {
        $mcp_tool_name: 'read-guide',
        $mcp_parameters: { id: 'runpod-pod-doctor' },
      }),
      { ...input, profile: 'directory' }
    );
    assert.equal(out?.properties.arg_id, undefined);
  });

  it('a real call carries its status, and a failed one its category', async () => {
    const wrapped = await connect('default', true);
    try {
      await wrapped.client.callTool({ name: 'list-guides', arguments: {} });
      await wrapped.client.callTool({ name: 'get-pod', arguments: {} });
      await wrapped.analytics?.flush();
      const calls = wrapped.sent.filter((e) => e.event === '$mcp_tool_call');
      const byTool = Object.fromEntries(
        calls.map((e) => [e.properties.$mcp_tool_name, e.properties])
      );
      assert.equal(byTool['list-guides']?.status, 200);
      assert.equal(byTool['list-guides']?.error_class, undefined);
      assert.equal(byTool['get-pod']?.status, 400);
      assert.equal(byTool['get-pod']?.error_class, 'validation');
    } finally {
      await wrapped.close();
    }
  });

  it('a guide read carries its guide kind', async () => {
    const wrapped = await connect('default', true);
    try {
      await wrapped.client.callTool({
        name: 'read-guide',
        arguments: { id: 'golden-path/06-dev-pod' },
      });
      await wrapped.analytics?.flush();
      const call = wrapped.sent.find((e) => e.event === '$mcp_tool_call');
      assert.equal(call?.properties.guide_kind, 'golden-path');
    } finally {
      await wrapped.close();
    }
  });

  it('keeps a guide kind on the default profile only, and only a plain label', () => {
    const props = { $mcp_tool_name: 'read-guide', guide_kind: 'reference' };
    assert.equal(
      filterEvent(event('$mcp_tool_call', props), input)?.properties.guide_kind,
      'reference'
    );
    assert.equal(
      filterEvent(event('$mcp_tool_call', props), {
        ...input,
        profile: 'directory',
      })?.properties.guide_kind,
      undefined
    );
    assert.equal(
      filterEvent(
        event('$mcp_tool_call', { guide_kind: 'Free text, from a client' }),
        input
      )?.properties.guide_kind,
      undefined
    );
  });

  it('marks every event with the hosted transport and the surface version', () => {
    const out = filterEvent(event('$mcp_tool_call', {}), input);
    assert.equal(out?.properties.transport, 'http');
    assert.equal(out?.properties.surface_version, SURFACE_VERSION);
  });
});

describe('loop-blocked event', () => {
  it('keeps the tool and the block length, nothing else', () => {
    const out = filterEvent(
      event(LOOP_BLOCKED_EVENT, {
        tool: 'get-pod',
        blocked_for_s: 600,
        note: 'anything else',
      }),
      input
    );
    assert.equal(out?.properties.tool, 'get-pod');
    assert.equal(out?.properties.blocked_for_s, 600);
    assert.equal(out?.properties.note, undefined);
    const bad = filterEvent(
      event(LOOP_BLOCKED_EVENT, {
        tool: 'not a tool name!',
        blocked_for_s: -1,
      }),
      input
    );
    assert.equal(bad?.properties.tool, undefined);
    assert.equal(bad?.properties.blocked_for_s, undefined);
  });

  it('is sent through the SDK with the caller id', async () => {
    const wrapped = await connect('default', true);
    try {
      await wrapped.analytics?.capture({
        event: LOOP_BLOCKED_EVENT,
        properties: { tool: 'get-pod', blocked_for_s: 600 },
      });
      await wrapped.analytics?.flush();
      const sent = wrapped.sent.find((e) => e.event === LOOP_BLOCKED_EVENT);
      assert.equal(sent?.properties.tool, 'get-pod');
      assert.equal(sent?.properties.blocked_for_s, 600);
      assert.equal(
        (sent as { distinctId?: string } | undefined)?.distinctId ??
          sent?.distinct_id,
        'a:0123456789abcdef'
      );
    } finally {
      await wrapped.close();
    }
  });
});
