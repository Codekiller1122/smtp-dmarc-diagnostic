# Ticket: product updates junked at Outlook after switching to Blastwave

**From:** Sam (growth engineer, Fernwave — team-analytics SaaS)

Last sprint we migrated all product email from MailRelay Pro to Blastwave for the
better API. Since the cutover, Outlook users barely receive us (junk folder), and
Gmail shows a question-mark avatar on our messages. Blastwave's checklist was
just "verify your domain" which we did — their dashboard shows the domain as
Verified with DKIM "active".

I diffed our DNS against the pre-migration backup and we never removed anything —
the old MailRelay include is still there, so I don't get how migration could break
SPF. Attached: current zone export, one junked message with full headers, and
this week's aggregate reports from Google and Microsoft.
