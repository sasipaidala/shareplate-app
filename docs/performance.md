# Performance results

|Measurement|Original|Improved|
|---|---:|---:|
|Initial JS, Vite gzip kB|84.47|74.51|
|CSS, gzip kB|7.33|3.78|
|One local desktop landing LCP, ms|780|428|

The original build used isolated browser fixtures. Single local observations do not establish a repeatable speedup. The dashboard, form and shared icon chunk add 3.24, 3.35 and 0.33 kB gzip on demand. Uploaded JPEGs are fetched separately and object URLs are released. No per-frame camera uploads. API calls use abort signals. Dashboard reads exclude photo bytes and return at most 200 records. Photo capacity checking sums stored lengths on creation. Replace this aggregate with transactional accounting at scale.

## Live lab

Chrome 159, web-vitals 6.2.3, three fresh contexts per width, no network throttling, service already running. Each visit opened login, registration and home. Medians from vitals.json follow.

|Width|LCP|CLS|INP|
|---|---:|---:|---:|
|1366|720 ms|0|40 ms|
|390 emulated|932 ms|0|40 ms|

Across these samples LCP was 480–1312 ms, INP 40–104 ms and database health round trips 99–382 ms. The separate recorded public Chrome donation journey observed 0.041 cumulative layout-shift sum. Its longest event metric is distinct from INP. No comparable legacy API timing exists. No physical mobile, cold-start, concurrent load or field percentile claim.
A later idle-service check initially returned an HTML wake-up page on the health URL. A retry returned HTTP 200 with JSON status ok. Monitor both the status and body after idle periods.
