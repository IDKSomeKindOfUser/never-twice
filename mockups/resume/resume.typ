// Резюме для игры Never Twice. Сборка: typst compile resume.typ Alisher-Khodzhaev.pdf
#let red = rgb("#c92a17")
#let ink = rgb("#241a14")
#set document(title: "Alisher Khodzhaev, full-stack developer, AI products", author: "Alisher Khodzhaev")
#set page(paper: "a4", margin: (x: 18mm, y: 12mm), fill: rgb("#fbf6ea"))
#set text(font: ("Segoe UI", "Arial"), size: 9.3pt, fill: ink, lang: "en")
#set par(leading: 0.62em, spacing: 0.75em)
#show link: set text(fill: red)
#let part(t) = block(above: 1.3em, below: 0.75em)[
  #text(size: 12.5pt, weight: 800, fill: red)[#t]
  #v(-0.55em)
  #line(length: 100%, stroke: (paint: red, thickness: 1.1pt, dash: (6pt, 4pt), cap: "round"))
]
#let item(name, note, side, body) = block(above: 0.95em, breakable: false)[
  #grid(columns: (1fr, auto), [*#name* #h(3pt) #text(fill: ink.lighten(25%))[#note]], text(fill: ink.lighten(25%))[#side])
  #v(-0.2em) #body
]

#text(size: 27pt, weight: 900)[Alisher Khodzhaev]
#v(-1.1em)
#text(size: 13pt, weight: 600)[Full-stack developer, AI products]
#v(-0.3em)
Kaliningrad, remote. Moving to Bishkek in July 2027. \
#link("mailto:alisherhodjaev7@gmail.com")[alisherhodjaev7\@gmail.com] #h(8pt) #link("https://t.me/Akuma_ali")[t.me/Akuma_ali] #h(8pt) #link("https://github.com/IDKSomeKindOfUser")[github.com/IDKSomeKindOfUser]

#part[About]
When a chore annoys me twice, I build an app for it. Three of those apps are live, and I use them myself. Two of them call a language model, so I test what happens when it fails or gets something wrong. My day job is second-line technical support: I reproduce bugs, write them up for developers and check the fixes.

#part[Projects]
#item("Remotable", "remote job search", link("https://remotable-beta.vercel.app")[remotable-beta.vercel.app])[
  Collects tech jobs from ten sources and compares each one with your country and skills.
  - I check how well it extracts data from postings on a set of 50 jobs labeled by hand.
  - AI requests are limited to 5 an hour per user and 200 a day for the whole site, and tests cover both limits.
  - I fixed a bug where one job in a rare currency made every job from that source disappear.
  - It has more than 500 tests. GitHub Actions runs them on every change.
]
#item("Prepka", "meal planner with AI", link("https://meal-prep-orpin-one.vercel.app")[meal-prep-orpin-one.vercel.app])[
  Plans a week of meals around calories and budget, with a shopping list and a cooking plan. Built with React, TypeScript and Supabase.
  - It calls a language model through an OpenAI-compatible API.
  - Tests cover rate limits, timeouts, lost connections, and empty or cut-off answers. There are more than 480 tests in total.
  - I fixed a bug that erased the user's text when the model returned an error.
]
#item("Na sluh", "podcast picker, in Russian", link("https://na-sluh.vercel.app")[na-sluh.vercel.app])[
  Asks four questions and suggests three things to listen to while your hands are busy.
]
#item("Never Twice", "3D board game in the browser", "")[
  My portfolio as a game, made with JavaScript and three.js.
]

#part[Skills]
*Main:* TypeScript, React, Next.js, Node.js, REST APIs, Git \
*AI:* language model APIs, checking model output on labeled examples, Claude Code, Codex \
*Data and tools:* PostgreSQL, Supabase, Docker, Vitest, GitHub Actions, Postman \
*Basic:* Python, FastAPI, PHP, MySQL, Linux \
*Languages:* Russian (native), English (B2)

#part[Experience]
#item("RedCore", "L2 Technical Support Specialist", "Nov 2025 – now")[
  I take the cases frontline support could not solve. I look through the CRM, admin panels and DevTools, then fix the problem or pass it to developers. I report bugs in Jira with steps and expected results, and repeat the steps after each fix.
]
#item("RedCore", "VIP Account Manager", "Apr – Nov 2025")[
  Answered clients in chat and by phone, and brought in the technical and finance teams for harder cases. Trained colleagues.
]
#item("Bitrix", "PHP Backend Engineer, internship", "Sep 2024 – May 2025")[
  Wrote backend code in PHP and worked with MySQL tables.
]
#item("RedCore", "Support Specialist", "Jul 2024 – Mar 2025")[
  Helped customers in chat, logged harder cases in Jira and followed them until they were closed.
]

#part[Education]
Bachelor's degree in Information Systems and Technologies, Immanuel Kant Baltic Federal University, 2025. My thesis was a FastAPI and React service for Moscow Exchange government bond data. Now studying for a master's in infocommunication technologies and communication systems.
