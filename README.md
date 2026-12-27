# CricketBuzz AI: Live Cricket Match Centre

A runnable, responsive full-stack web application with two-player cricket scoring, WebSocket live scoreboards, persistent JSON storage, sign-in, role checks, commentary, deterministic ground-truth AI-style match summaries and chase projections.

## Quick start

Requirements: Node.js 18+ and npm.

```bash
npm install
# Recommended: set a secure JWT_SECRET in your terminal environment
npm start
```

Open **http://localhost:3000**.

### Try a match with 2 people

1. Create an account and click **Create a match**. The first registered user is a site admin; the creator is also the match host.
2. Open the site in a second browser/incognito window, create a different account, then open the same match from **Discover matches** and click **Join**.
3. The host clicks **Start match**.
4. The first user records first-innings deliveries. The second user records second-innings deliveries. Both boards update in real time via WebSockets.
5. View timeline, auto commentary, projections and ask questions like **What's the target?** or **What happened recently?**

## Architecture

- **Frontend:** vanilla HTML, CSS and JS. Responsive scorecard, 2-player lobby, controls, event commentary, predictions, Q&A.
- **Backend:** Node.js + Express REST API + `ws` WebSocket push. Route protection via signed JWT and passwords hashed using bcrypt.
- **Persistence:** `server/data.json` written atomically after updates; excluded from git. Suitable for local demos, not horizontally scaled deployments.
- **Grounded analyst:** commentary and Q&A are derived strictly from authoritative score/timeline data. Heuristic projected scores/chase probabilities are indicative only and not calibrated ML models. **No third-party AI API or key required.**
- **Fair play:** only the batting team account can record that innings. Wides/no-balls add one extra without a legal ball. Wicket limit 10; max overs 20 per innings; chase ends as soon as target is passed.

## API

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/signup` | Public | Create user |
| POST | `/api/auth/signin` | Public | Obtain JWT |
| GET | `/api/me` | Signed in | Current user |
| GET | `/api/matches` | Public | All match summaries |
| POST | `/api/matches` | Signed in | Create match |
| GET | `/api/matches/:id` | Public | Score, commentary, last 40 timeline events |
| POST | `/api/matches/:id/join` | Signed in | Join lobby |
| POST | `/api/matches/:id/start` | Host | Begin match when full |
| POST | `/api/matches/:id/ball` | Active batting account | `{ "action": "4" }` (0,1,2,3,4,6,W,wide,noball) |
| GET | `/api/matches/:id/commentary` | Public | Full commentary |
| POST | `/api/matches/:id/ai` | Signed in | `{ "question": "Who will win?" }` |
| GET | `/api/matches/:id/timeline` | Site admin or host | Full event history |
| GET | `/api/health` | Public | Health check |

WebSocket: `ws://localhost:3000/ws?match=<match-id>` emits `{type:"match",match:{...}}` after each mutation.

## Notes / limitations

- This package is a complete **local demo/MVP**, not a production deployment. Replace JSON persistence with PostgreSQL for multi-instance production use, add rate limiting, HTTPS, proper secret management, tests/integration CI and server-side event audit policy.
- The analyst is explainable rule-based match intelligence, not an LLM. It never fabricates unrecorded player stats. A future enhancement could integrate a real model using only validated match facts.
- Token is stored in browser localStorage for simplicity; production code should consider secure httpOnly cookie sessions.
- Individual named batsmen/bowlers, bowling rotations, and extras beyond one-run wide/no-ball are outside the MVP.
