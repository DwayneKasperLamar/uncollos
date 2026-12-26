"""Ready-made emails staff start from in the Atelier: outreach to businesses (event managers, venues, shops, furniture makers,
offices, hotels, artists) and notes to customers. Each is a starting point, not a promise: anything only Uncollos can decide
(a commission, a date, an offer) is written in [brackets], and an email with [brackets] left in it is not sent.

{name} is filled in for each person it goes to (the name written next to their address), or "there" when none was given."""

from app.catalogue import Camel

PLAY = "https://play.google.com/store/apps/details?id=com.blaxksheep.uncollos"
SITE = "https://uncollos.site"


class Starter(Camel):
    key: str
    group: str  # "Businesses" or "Customers"
    name: str
    about: str  # who it is for, in one line
    layout: str
    subject: str
    body: str
    button_text: str = ""
    button_url: str = ""


def _s(key: str, group: str, name: str, about: str, layout: str, subject: str, body: str, button: str = "", url: str = "") -> Starter:
    return Starter(key=key, group=group, name=name, about=about, layout=layout, subject=subject, body=body.strip(), button_text=button, button_url=url)


B, C = "Businesses", "Customers"
SIGN = "Dwayne\nUncollos · uncollos.site"
STOP = "If this is not for you, reply STOP and we will not write again."

STARTERS: list[Starter] = [
    # ---------------- businesses ----------------
    _s("events", B, "Event managers: list your event", "People who run concerts, parties, art shows and festivals", "event",
       "Sell tickets to {name}'s next event on Uncollos", f"""
Hello {{name}},

I run Uncollos, an app where people in Nigeria buy framed art and find things to do. Events have their own page in the app, with a poster, the place and the time, and tickets are bought right there.

We would like to list your next event. It costs you nothing to be listed: [what we charge per ticket sold, e.g. "we keep 5% of each ticket"]. You see every ticket sold, and people show their ticket at the door from their phone.

If you send me the poster, the date, the place and the ticket prices, I will set it up and send you a link to check before it goes live.

{SIGN}

{STOP}""", "See Uncollos", PLAY),
    _s("venues", B, "Event centres and venues", "Halls, lounges, galleries and spaces that host events", "announce",
       "Art for {name}'s walls, and your events in our app", f"""
Hello {{name}},

Uncollos makes numbered, framed art and sells it through our app. Two things we can do for a venue like yours:

1. List the events you host in the app, with tickets sold there, so new people find you.
2. Hang framed pieces on your walls. Guests scan the QR code on a frame to see the piece and buy their own copy. [What the venue gets: a share of each sale, or the art at a lower price.]

Could I visit for fifteen minutes on [day] to show you a few pieces?

{SIGN}

{STOP}""", "See the art", SITE),
    _s("shops", B, "Shops: become a partner shop", "Décor, gift and lifestyle shops that could hold our framed pieces", "announce",
       "Become an Uncollos partner shop, {name}", f"""
Hello {{name}},

Uncollos makes numbered, framed art. Each piece is made in only so many copies, and every copy has a QR code that proves it is real.

Partner shops hold real copies on their walls. Our app shows people the partner shops close to them, and they can tell the shop they are on their way. You sell the pieces in your shop [and keep X% of each sale / buy them at a partner price of X].

You can apply from the app (the You tab, then Become a partner store), or reply to this email and I will set it up with you.

{SIGN}

{STOP}""", "Get the app", PLAY),
    _s("furniture", B, "Furniture stores and makers", "Workshops and stores that make or sell furniture", "newart",
       "Show {name}'s furniture to people buying art", f"""
Hello {{name}},

Uncollos is an app where people buy framed art for their homes, and many of them are furnishing a room at the same time. We have a Furniture section, made to order: buyers see the photos, ask about a piece in the chat, and we agree a price with them.

We would like to show your pieces there. You send us photos and how long each takes to make; we answer buyers and pass the order to you. [How we share the price: e.g. "you set your price, we add our part on top".]

If that sounds good, reply with a few photos of the pieces you would like to show first.

{SIGN}

{STOP}""", "See Uncollos", PLAY),
    _s("offices", B, "Offices and companies", "Offices, banks, startups, clinics: framed art for their walls or as gifts", "offer",
       "Framed art for {name}'s office", f"""
Hello {{name}},

Uncollos makes numbered, framed art in Nigeria, delivered to your door. We frame and hang pieces for offices: reception walls, meeting rooms, corridors. Companies also buy them as gifts for staff and clients at the end of the year.

For orders of [10] pieces or more: [the office price or discount]. We can bring a few pieces to show you before you choose.

Would [day] work for a short visit?

{SIGN}

{STOP}""", "See the art", SITE),
    _s("hotels", B, "Hotels, short-lets and restaurants", "Places with rooms and walls that guests look at", "announce",
       "Art for {name}'s rooms", f"""
Hello {{name}},

Uncollos makes numbered, framed art and delivers across Nigeria. Hotels, short-let apartments and restaurants use our pieces to give each room its own feel, and guests can scan a frame's QR code to buy a copy for their own home.

[What we offer: the art at a lower price, or a share of every copy guests buy.]

I can send you a short list of pieces that would suit your rooms. Which city are you in?

{SIGN}

{STOP}""", "See the art", SITE),
    _s("artists", B, "Artists: sell numbered prints", "Painters, photographers and illustrators", "letter",
       "Your work as numbered, framed prints, {name}", f"""
Hello {{name}},

I run Uncollos, where people buy numbered, framed art. Each piece is made in a limited number of copies, and every copy carries a QR code with the copy number.

I like your work and would like to sell some of it as prints. We print, frame, deliver and look after the buyers; you are paid [your share of each copy sold] every [month].

Could you send me a few pieces you would be happy to sell this way?

{SIGN}

{STOP}""", "See Uncollos", SITE),
    _s("follow", B, "Follow-up, a week later", "For anyone who did not answer the first email", "letter",
       "Following up, {name}", f"""
Hello {{name}},

I wrote to you last week about Uncollos and did not want it to get lost in your inbox.

In short: [one line of what we offered them]. It takes ten minutes to set up and costs you nothing to start.

Is this something you would like to try? A yes or no is fine.

{SIGN}

{STOP}"""),
    # ---------------- customers ----------------
    _s("welcome", C, "Welcome", "Someone who just made an account", "announce",
       "Welcome to Uncollos, {name}", f"""
Hello {{name}},

Thank you for joining Uncollos. Here is how it works: pick a piece, choose its size and frame, and a rider brings it to your door. Every numbered copy has a QR code that shows it is real.

New pieces arrive every week. Save the ones you like and we will let you know when copies are running out.

{SIGN}""", "Open Uncollos", PLAY),
    _s("newart", C, "New art", "Everyone, when an album gets new pieces", "newart",
       "[Ten] new [Abstract] pieces", f"""
Hello {{name}},

[A line about the new pieces: the artist, the colours, the mood.]

Each one is numbered and comes framed, ready to hang. When every copy is sold, it is gone.

{SIGN}""", "See the new art", PLAY),
    _s("offer", C, "An offer", "Everyone, for a sale with an end date", "offer",
       "[20%] off [Nature] prints until [Sunday]", f"""
Hello {{name}},

Until [Sunday], every [Nature] print is [20%] off, framed and delivered to your door. The price in the app already includes it.

{SIGN}""", "Shop the offer", PLAY),
    _s("event", C, "An event", "Everyone near the city of the event", "event",
       "[Event name], [date]", f"""
Hello {{name}},

[What happens there, in one or two sentences.]

Where: [place], [city]
When: [date], [time]

Tickets are in the app, and your ticket is on your phone at the door.

{SIGN}""", "Get a ticket", PLAY),
    _s("bag", C, "Still in your bag", "Someone who left pieces in their bag", "letter",
       "Your pieces are still waiting, {name}", f"""
Hello {{name}},

You left a few pieces in your bag. Numbered copies sell out, so they may not wait for long.

Your bag is saved in the app, with the size and frame you chose.

{SIGN}""", "Open my bag", PLAY),
    _s("thanks", C, "Thank you for your order", "Someone whose piece was delivered", "letter",
       "Thank you, {name}", f"""
Hello {{name}},

Your piece should be on your wall by now. Thank you for buying from us.

Scan the QR code on the back of the frame any time to see your copy number. If anything arrived wrong or damaged, reply to this email and a person on the team will sort it out.

We would love to see it hanging: send us a photo and we may share it (only with your yes).

{SIGN}"""),
    _s("missyou", C, "We miss you", "Someone who has not opened the app in a while", "announce",
       "A lot has changed on the walls, {name}", f"""
Hello {{name}},

Since you last looked, [number] new pieces have arrived, and [an album] has a few copies left.

[One line about something new: memes, furniture, an event.]

{SIGN}""", "Take a look", PLAY),
    _s("december", C, "Detty December", "Everyone, in December", "offer",
       "Detty December: [15%] off framed prints", f"""
Hello {{name}},

December is for full houses. Make the walls ready: until [31 December], framed prints are [15%] off, and orders before [date] reach Lagos before Christmas.

Framed art is a good gift too. We deliver to the person, with a note from you.

{SIGN}""", "Shop December picks", PLAY),
]


def fill(text: str, name: str) -> str:
    """The person's name in place of {name}."""
    return text.replace("{name}", name.strip() or "there")
