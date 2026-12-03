---
'@runpod/mcp-server': minor
---

`X-Runpod-Analytics: off` now also turns off AI feedback on the hosted server. With the header, `report_feedback`, `save_to_journal`, `ask_question` and `read_journal` are not listed, a call to one answers as an unknown tool, and the `initialize` briefing does not describe them. A client that already sends the header for analytics loses `read_journal`, its own account's lessons, as well. Without it, the briefing now says agents are free to tell their user about these tools and what they send with them, and neither the briefing nor the `read_journal` description asks for a journal read at the start of every task.
