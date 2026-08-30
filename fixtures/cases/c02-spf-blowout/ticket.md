# Ticket: order confirmations bouncing back with "SPF PermError"

**From:** Marcus (ops manager, TrailForge — outdoor gear shop)

Over the last two years we've bolted on a helpdesk (HelpdeskHQ), a CRM
(CRMCloud), a billing tool (BillingBot), and moved sending to MailRelay Pro. Each
vendor's setup guide said "add our include to your SPF record", so we did, every
time.

This month order confirmations started going to junk at Microsoft, and one
bounce-back literally says "SPF PermError". I pasted our SPF into a random online
checker and it lit up red but I don't understand why — every include in there is
one our vendors told us to add. DNS export, a captured message, and our last DMARC
report attached. We've never set up DKIM — MailRelay keeps nagging us about it but
it looked optional.
