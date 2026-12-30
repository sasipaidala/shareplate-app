# Future SASI.DEV integration

Use [the live site](https://shareplate-sasi.onrender.com/) as a separate link today. Production currently denies all iframe ancestors. Once the owner confirms the one final HTTPS portfolio origin, set PORTFOLIO_ORIGIN to that exact origin without port, wildcard, path or trailing slash and manually redeploy. Only /embed then grants that ancestor under CSP and omits X-Frame-Options. Keep all other paths denied. The parent must allow this exact SharePlate origin in frame-src.

~~~html
<iframe src="https://shareplate-sasi.onrender.com/embed"
  title="SharePlate private demonstration"
  sandbox="allow-scripts allow-forms allow-same-origin"
  referrerpolicy="no-referrer" loading="lazy"></iframe>
~~~

Use a distinct origin, allow ordinary scrolling and keyboard focus, and provide an external standalone link. No cross-frame messaging, automatic personal login or third-party cookies. The embedded UI exposes demo actions and upload. Camera stays disabled by Permissions Policy even if the parent attempts delegation. A simulated approved HTTPS parent and child routing to the real local Flask service exercised this denial and upload preview in Edge. Retest actual domains before enabling any integration.

## Résumé correction for owner review

The supplied résumé lists Node.js, PostgreSQL, OpenCV scoring and real-time tracking. The original GitHub implementation used Node for frontend tooling, Flask for its server, in-memory lists and a randomized client score. The current branch adds PostgreSQL, Pillow image checks and explicit status updates with polling. Matching uses area text. No GPS telemetry or OpenCV engine is present. The résumé and other repositories were left unchanged.

Suggested wording

> Built a React and Flask food redistribution platform with PostgreSQL, role-based access for donors, NGOs, volunteers and coordinators, camera capture and server-side photo quality checks. Implemented area-based discovery, pickup coordination and delivery history.
