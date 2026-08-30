# Ticket: Gmail deferrals spiking, "temporarily rate limited"

**From:** Tomás (marketing ops, Luxe Interiors)

Since early August a chunk of our campaign volume gets deferred by Gmail with
"temporarily rate limited due to sender reputation" and more of what does deliver
lands in Promotions→Spam. Two things changed recently: (1) we launched
post-purchase surveys with SurveySnap, and their onboarding had us add a DNS
record; (2) legal made us move the unsubscribe link into the footer text only.

Our email designer says the DKIM test in MailRelay passes fine, so I don't think
it's DNS, but I'm out of ideas. Attached the zone export, one captured campaign
message, and last week's Google aggregate report. ~120k sends/week.
