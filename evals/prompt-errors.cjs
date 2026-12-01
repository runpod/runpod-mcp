// Each error-recovery case carries the same conversation three ways, differing
// only in how the failed tool result reaches the model: the legacy text alone
// (`text`, what a client that ignores structuredContent shows), the error
// envelope alone (`envelope`), or both, text first (`both`). How a given
// client renders structuredContent is not established; these bracket it.
module.exports.text = ({ vars }) => vars.text;
module.exports.envelope = ({ vars }) => vars.envelope;
module.exports.both = ({ vars }) => vars.both;
