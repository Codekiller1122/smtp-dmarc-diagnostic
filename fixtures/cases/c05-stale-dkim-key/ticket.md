# Ticket: every issue since the security audit goes to spam

**From:** Jonah (solo publisher, PixelPress — weekly indie-dev newsletter)

After a security audit two weeks ago I rotated our DKIM keys like the auditor
recommended — regenerated the pair in MailRelay Pro and saved. Since exactly that
day, every single issue lands in spam for Gmail and Fastmail readers. 4,100
subscribers, open rate went from 52% to 11%.

I compared my DNS against MailRelay's docs letter by letter: the selector px2 is
there, TXT record present, v=DKIM1, k=rsa, a long p= blob. Everything LOOKS right.
The audit report said our setup was "excellent" so I'm inclined to think Gmail
changed something on their side. Attached: DNS export, a "show original" from my
test account, and the aggregate report from the day after rotation.
