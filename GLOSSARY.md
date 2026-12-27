# Quotify

Quotify answers a business's clients on WhatsApp and sends them price quotes.

## Language

**Business**:
The company that uses Quotify. Its person in the dashboard is the owner.
_Avoid_: Merchant, shop, tenant

**Client**:
The person who writes to a business on WhatsApp and asks for a price.
_Avoid_: Customer, buyer

**Reply**:
Any message the agent writes to a client, with or without a price.

**Owner message**:
A message the owner writes to a client in the dashboard. Stored with the sender `staff`.
_Avoid_: Manual reply, staff message

**Pause**:
The agent stays quiet in one conversation until the owner resumes it. Different from
"agent off" in Settings, which covers every client.
_Avoid_: Mute, takeover

**Quote**:
A reply that gives a price, with its lines and total. A reply without a price is never a quote.
_Avoid_: Estimate, offer

**Held reply**:
A reply that waits for the owner to approve or reject it. The client has not received it.
_Avoid_: Pending message, draft

**Order**:
A quote that the client confirmed, at the total the owner sent.
_Avoid_: Sale, purchase
