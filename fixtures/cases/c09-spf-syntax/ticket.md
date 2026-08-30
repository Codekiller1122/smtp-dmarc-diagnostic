# Ticket: "not delivered" bounces on order receipts after DNS cleanup

**From:** Ray (owner, Gearbox Parts — auto-parts web shop)

I did a DNS "cleanup" in our registrar panel two weeks ago — consolidated some
records and retyped a few that had weird spacing. Since then, customers on
Outlook and Gmail report our order receipts either bounce or go to junk. One
bounce says "550 SPF check failed - permanent error".

I've stared at the SPF record for an hour, it names our server IP and the backup
mailer like before. We're a three-person shop, receipts only, maybe 200 emails a
day, no marketing blasts. DNS export, a junked receipt, and the only report XML
we get are attached. What did I break?
