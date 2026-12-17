# Docly Apps

Product site for **Docly Apps, LLC**. Invoices to Excel, a developer playground, pricing, and consulting.

Live: https://doclyapps.com (GitHub Pages). Merging to `main` publishes the site.

The homepage is static: `index.html`, `site.css`, and `site.js`. Interactive calls use `https://api.doclyapps.com`. On doclyapps.com those calls go to the API. On any other origin the five sample invoices and the playground fall back to saved sample data, and account, checkout, waitlist, and consulting forms say the API didn't answer.

`CNAME` and `.nojekyll` stay as they are. `privacy.html` and `terms.html` are the company privacy policy and terms.

`home.html`, `about.html`, and `contact.html` are the earlier company pages. The privacy policy and terms still link to them.
