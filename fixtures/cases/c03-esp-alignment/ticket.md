# Ticket: payment notifications quarantined at customer domains

**From:** Dana (platform lead, NovaPay — payment notifications)

We onboarded MailRelay Pro three weeks ago using their default setup, and their
dashboard shows everything green: "SPF: PASS, DKIM: PASS" on every send. Yet
enterprise customers on Google Workspace tell us our payout notifications go to
quarantine, and their IT teams keep sending us screenshots that say "DMARC fail".

How can DMARC fail when both SPF and DKIM pass?? MailRelay's status page is green,
our checker shows the include is in place, and honestly their support has stopped
replying. Attached: DNS export, a quarantined message sample from a customer
admin, and the last two aggregate reports. We send ~40k notifications/day, this is
our worst incident of the year.
