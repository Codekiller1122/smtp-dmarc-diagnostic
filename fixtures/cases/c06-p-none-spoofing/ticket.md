# Ticket: customers receiving convincing phishing "from us"

**From:** Elena (security officer, Meridian Bank)

Three customers this week forwarded us phishing emails that show our exact domain
in the From line — not look-alikes, literally notifications@meridian-bank.example
— asking them to "verify" their cards. Our IT provider checked our SPF and DKIM
and both pass on every test they ran; they say our email authentication is
configured correctly and the phishing "must be spoofed elsewhere".

Compliance wants an answer this week. I've attached our DNS export, a sample of
our own legitimate notification as received, and the last two DMARC aggregate
reports, which honestly I don't know how to read. If our authentication is
"correct", why does any of this reach customers at all?
