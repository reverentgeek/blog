# site-agent (copied)

The Q&A agent's request handler, copied from the [mongodb-site-agent](https://github.com/reverentgeek/mongodb-site-agent) repo (`src/`) while it's
proven on this site. Edit it there and copy it back, until it's published as a package.
Ingestion (`scripts/ingest.js`) and tuning stay in that repo.

`netlify/functions/ask.js` serves it at `/api/ask`; the chat widget is
`src/assets/js/agent.js`.
