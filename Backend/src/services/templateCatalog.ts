import type { Slide } from '@slidegenie/shared';

/**
 * The extended template catalogue: together with the 12 hand-made templates in templates.ts every
 * category has 10 templates. Each entry is written compactly and expanded into starter slides here.
 *
 * sections: "code:Slide title" joined by "|". Codes →
 *   b bullets · n numbered list · 2 two-column · s big-stat · c three-cards · t timeline · p process
 *   x comparison table · q quote · h section header · r image-right · l image-left · f full-bleed
 *   g chart · k callout · z closing (last slide)
 * Starter slides only use [bracketed] placeholders — never invented numbers.
 */
export interface CatalogEntry {
  id: string; name: string; emoji: string; themeId: string; description: string; focus: string; sections: string;
}

type Cat = { category: string; guide: string; image: string; entries: [string, string, string, string, string, string, string][] };

const CATALOG: Cat[] = [
  {
    category: 'Business', image: 'business meeting office',
    guide: 'Business presentation: one key message per slide, clear structure, recommendations and next steps at the end. Confident, plain business English.',
    entries: [
      ['business-qbr', 'Quarterly Business Review', '📊', 'corporate', 'Results vs targets, highlights, misses and next-quarter priorities', 'Quarterly business review: compare results with targets, explain variances honestly, end with priorities.', 's:Quarter at a glance|g:Performance trend|2:Wins and misses|x:Target vs actual|c:Priorities next quarter|z:Asks and next steps'],
      ['business-strategy', 'Strategy Plan', '🧭', 'executive', 'Vision, strategic pillars, roadmap and success measures', 'Strategy plan: start from the current position, define vision, 3 pillars, a phased roadmap and measurable goals.', 'h:Where we are today|b:Vision and mission|c:Strategic pillars|t:Three-year roadmap|s:How we measure success|z:What happens next'],
      ['business-annual-review', 'Annual Review', '📅', 'slate', 'A year of results, milestones, lessons and goals for next year', 'Annual review: year in numbers, milestones timeline, lessons learned, goals for next year. Celebratory but factual.', 's:The year in numbers|t:Milestones|c:Highlights|2:Lessons learned|n:Goals for next year|z:Thank you'],
      ['business-proposal', 'Business Proposal', '📝', 'sand', 'Problem, proposed solution, scope, cost and timeline for a client', 'Business proposal: client problem, proposed solution, scope, deliverables, timeline, investment, why us, next step.', 'b:Understanding your needs|r:Proposed solution|c:Deliverables|t:Timeline|x:Investment options|z:Next steps'],
      ['business-plan', 'Business Plan', '🗺️', 'forest', 'Market, model, operations, financial outlook and funding needs', 'Business plan: opportunity, market, business model, operations, marketing plan, financial outlook, funding needs.', 'b:The opportunity|s:Market size|c:Business model|p:Operations plan|g:Financial outlook|z:Funding required'],
      ['business-team-update', 'Team Meeting Update', '🗓️', 'ocean', 'Weekly or monthly team update with progress, blockers and plans', 'Team meeting update: short and scannable — progress, metrics, blockers, decisions needed, plan for next period.', 'n:Agenda|s:Progress this period|2:Done vs in progress|k:Blockers and help needed|b:Decisions needed|z:Plan for next period'],
      ['business-consulting', 'Consulting Recommendations', '🧠', 'minimal', 'Situation, complication, findings and recommendations (SCR)', 'Consulting deck using situation → complication → resolution; action titles that state the insight; evidence on every slide.', 'b:Situation|k:Complication|c:Key findings|x:Options assessed|b:Recommendation|t:Implementation plan|z:Next steps'],
      ['business-board', 'Board Meeting Deck', '🏢', 'onyx', 'Executive summary, financials, risks and resolutions for the board', 'Board meeting deck: executive summary, financial performance, strategic updates, risks, resolutions requiring approval. Formal tone.', 'b:Executive summary|g:Financial performance|c:Strategic updates|x:Key risks|n:Resolutions for approval|z:Questions'],
    ],
  },
  {
    category: 'Education', image: 'students classroom learning',
    guide: 'Educational presentation: learning objectives first, one concept per slide in simple language, examples and analogies, recap and questions at the end.',
    entries: [
      ['edu-lecture', 'University Lecture', '🏫', 'paper', 'Structured lecture with theory, examples and discussion questions', 'University lecture: outline, key theories, worked examples, critical discussion, summary and reading list.', 'n:Today’s outline|b:Key theory|r:Worked example|2:Arguments for and against|c:Summary|z:Discussion questions'],
      ['edu-science', 'Science Lesson', '🔬', 'chalk', 'Hypothesis, experiment steps, observations and conclusions', 'Science lesson: question, hypothesis, materials, experiment steps, observations, conclusion, real-world link.', 'b:The big question|k:Our hypothesis|p:Experiment steps|g:Observations|c:What we learned|z:Quiz time'],
      ['edu-history', 'History Lesson', '🏛️', 'sand', 'Timeline of events, key people, causes and consequences', 'History lesson: context, timeline of events, key people, causes and consequences, primary-source quote, reflection.', 'b:Setting the scene|t:Timeline of events|c:Key people|2:Causes and consequences|q:In their own words|z:Reflection questions'],
      ['edu-language', 'Language Class', '🗣️', 'vibrant', 'Vocabulary, grammar rules, examples and practice exercises', 'Language class: vocabulary with examples, one grammar rule at a time, example sentences, practice exercises.', 'b:Today’s goals|c:New vocabulary|2:Grammar rule|r:Examples in context|n:Practice exercises|z:Homework'],
      ['edu-workshop', 'Training Workshop', '🛠️', 'ocean', 'Hands-on workshop with agenda, activities and takeaways', 'Training workshop: agenda, why it matters, concepts, hands-on activities with steps, common mistakes, takeaways.', 'n:Workshop agenda|b:Why this matters|p:Hands-on activity|2:Do and don’t|c:Key takeaways|z:Resources'],
      ['edu-thesis', 'Thesis Defense', '🎓', 'executive', 'Research question, method, results and contribution', 'Thesis defense: research question, literature gap, methodology, results with charts, discussion, contribution, future work.', 'b:Research question|k:Gap in the literature|p:Methodology|g:Results|2:Discussion|c:Contributions|z:Future work and questions'],
      ['edu-student-project', 'Student Project', '📚', 'aurora', 'Topic, research, findings and conclusion for a school or college project', 'Student project: introduction, objectives, research done, findings, conclusion, references. Clear and simple.', 'b:Introduction|n:Objectives|l:Our research|c:Findings|b:Conclusion|z:References and thanks'],
      ['edu-course-intro', 'Course Introduction', '🗂️', 'corporate', 'Syllabus, schedule, grading and expectations for a new course', 'Course introduction: welcome, learning outcomes, weekly schedule, assessment and grading, rules, resources.', 'b:Welcome|c:Learning outcomes|t:Course schedule|x:Assessment and grading|b:Class expectations|z:Resources and contact'],
      ['edu-kids', 'Kids Learning', '🧸', 'rose', 'Colourful, simple lesson for young learners with a fun quiz', 'Kids lesson: very simple words, big visuals, one idea per slide, fun facts, a short game or quiz.', 'f:Let’s learn!|c:Fun facts|r:Look and learn|p:Step by step|n:Quiz game|z:Great job!'],
    ],
  },
  {
    category: 'Marketing', image: 'marketing creative team',
    guide: 'Marketing presentation: audience-focused and energetic, short punchy headlines, image-heavy, clear KPIs.',
    entries: [
      ['mkt-social-media', 'Social Media Strategy', '📱', 'vibrant', 'Platforms, content pillars, posting calendar and KPIs', 'Social media strategy: goals, audience, platform roles, content pillars, posting calendar, KPIs and budget.', 'b:Goals|c:Content pillars|x:Platform roles|t:Posting calendar|s:KPIs|z:Let’s go'],
      ['mkt-brand-guidelines', 'Brand Guidelines', '🎨', 'minimal', 'Mission, voice, logo use, colours and typography', 'Brand guidelines: brand story, values, voice and tone, logo usage do/don’t, colour palette, typography, imagery style.', 'h:Our brand|q:Brand promise|c:Brand values|2:Voice: do and don’t|b:Colours and typography|f:Imagery style|z:Questions'],
      ['mkt-product-launch', 'Product Launch', '🚀', 'aurora', 'Launch story, audience, channels, timeline and success metrics', 'Product launch plan: product story, target audience, positioning, launch timeline, channels, success metrics.', 'f:Introducing [product]|b:Why it matters|c:Who it is for|t:Launch timeline|x:Channels and roles|s:Success metrics|z:Launch day'],
      ['mkt-content-plan', 'Content Marketing Plan', '✍️', 'paper', 'Topics, formats, distribution and editorial calendar', 'Content marketing plan: audience questions, content pillars, formats, editorial calendar, distribution, measurement.', 'b:Audience questions|c:Content pillars|2:Formats and channels|t:Editorial calendar|g:Measurement|z:Next steps'],
      ['mkt-seo-report', 'SEO Report', '🔎', 'ocean', 'Traffic, rankings, technical issues and recommendations', 'SEO report: traffic summary, keyword rankings, top pages, technical issues, backlinks, prioritised recommendations.', 's:Traffic summary|g:Organic trend|x:Keyword rankings|k:Technical issues|n:Recommendations|z:Next month'],
      ['mkt-market-research', 'Market Research', '📈', 'slate', 'Market size, segments, competitors and customer insights', 'Market research: research questions, method, market size, segments, competitor landscape, customer insights, implications.', 'b:Research questions|s:Market size|c:Customer segments|x:Competitor landscape|q:Voice of the customer|z:Implications'],
      ['mkt-campaign-results', 'Campaign Results', '🏁', 'sunset', 'Campaign recap with reach, engagement, conversions and lessons', 'Campaign results: objectives, what we ran, reach and engagement, conversions, best creatives, lessons, next campaign.', 'b:Objectives|f:What we ran|s:Results|g:Performance over time|2:What worked and what didn’t|z:Next campaign'],
      ['mkt-influencer', 'Influencer Marketing Plan', '🌟', 'rose', 'Creator selection, collaboration types, budget and tracking', 'Influencer marketing plan: goals, creator criteria, shortlist, collaboration formats, timeline, budget, tracking.', 'b:Goals|c:Creator criteria|x:Shortlist|p:Collaboration flow|s:Budget|z:Tracking and reporting'],
      ['mkt-email', 'Email Marketing Plan', '📧', 'forest', 'Segments, journeys, campaigns and performance benchmarks', 'Email marketing plan: list segments, automated journeys, campaign calendar, content ideas, KPIs (open, click, conversion).', 'c:Audience segments|p:Automated journeys|t:Campaign calendar|b:Content ideas|s:Target KPIs|z:Next steps'],
    ],
  },
  {
    category: 'Startup', image: 'startup founders team',
    guide: 'Startup deck: one idea per slide, bold short headlines, evidence over adjectives, a clear ask.',
    entries: [
      ['startup-seed', 'Seed Round Pitch', '🌱', 'aurora', 'Concise seed pitch: problem, solution, traction and the ask', 'Seed pitch: problem, solution, why now, early traction, market, team, the ask and use of funds.', 'b:The problem|r:Our solution|k:Why now|s:Early traction|c:The team|x:Use of funds|z:The ask'],
      ['startup-demo-day', 'Demo Day Pitch', '🎤', 'neon', 'Fast, punchy 3-minute pitch built for demo day', 'Demo day pitch: 3 minutes — hook, problem, product demo moment, traction, market, the ask. Extremely short text.', 'f:[One-line hook]|b:The problem|r:Product demo|s:Traction|s:Market|z:The ask'],
      ['startup-investor-update', 'Investor Update', '📬', 'slate', 'Monthly or quarterly update: metrics, wins, challenges, asks', 'Investor update: KPIs, highlights, lowlights, product progress, hiring, runway, asks for help.', 's:Key metrics|g:Growth trend|2:Highlights and lowlights|t:Product progress|s:Runway|z:How you can help'],
      ['startup-roadmap', 'Product Roadmap', '🛣️', 'midnight', 'Vision, themes, now / next / later and milestones', 'Product roadmap: product vision, user problems, themes, now/next/later, milestones, dependencies, success metrics.', 'q:Product vision|c:Roadmap themes|x:Now · Next · Later|t:Milestones|k:Dependencies and risks|z:Feedback welcome'],
      ['startup-mvp', 'MVP Showcase', '🧪', 'vibrant', 'What we built, what we learned from users and what is next', 'MVP showcase: hypothesis, what we built, user feedback, key learnings, metrics, next iteration.', 'k:Our hypothesis|r:What we built|q:What users said|c:Key learnings|s:Early metrics|z:Next iteration'],
      ['startup-saas', 'SaaS Pitch Deck', '☁️', 'ocean', 'Subscription business: ARR, churn, unit economics and growth', 'SaaS pitch: problem, product, ideal customer, pricing tiers, ARR growth, churn and unit economics, go-to-market, ask.', 'b:The problem|r:The product|x:Pricing tiers|g:ARR growth|s:Unit economics|p:Go-to-market|z:The ask'],
      ['startup-fintech', 'Fintech Pitch', '💳', 'executive', 'Financial product pitch with compliance, trust and growth', 'Fintech pitch: customer pain, product, regulation and compliance, trust and security, business model, traction, ask.', 'b:Customer pain|r:Our product|c:Trust and security|k:Regulation and compliance|s:Traction|z:The ask'],
      ['startup-impact', 'Social Impact Startup', '🌍', 'forest', 'Mission, beneficiaries, impact model and sustainability', 'Social impact startup: mission, problem scale, beneficiaries, solution, impact metrics, revenue model, partners, ask.', 'q:Our mission|s:Scale of the problem|r:Our solution|c:Impact so far|2:Revenue and sustainability|z:Partner with us'],
      ['startup-accelerator', 'Accelerator Application', '⚡', 'royal', 'Team, idea, progress and why this programme', 'Accelerator application: founders, idea in one line, progress, insight, market, why this programme, goals for the batch.', 'c:Founders|b:The idea in one line|t:Progress so far|k:Our unique insight|s:Market|z:Goals for the programme'],
    ],
  },
  {
    category: 'Technology', image: 'technology code servers',
    guide: 'Technology presentation: precise terminology, diagrams and flows over prose, trade-offs stated clearly.',
    entries: [
      ['tech-architecture', 'Software Architecture', '🏗️', 'midnight', 'System context, components, data flow and design decisions', 'Software architecture: context, requirements, component overview, data flow, key design decisions, trade-offs, next steps.', 'b:Requirements|c:Components|p:Request flow|x:Design decisions|2:Trade-offs|z:Next steps'],
      ['tech-ai-ml', 'AI / ML Project', '🤖', 'aurora', 'Problem, data, model, evaluation and deployment', 'AI/ML project: problem framing, data, approach and model, evaluation metrics, results, deployment, ethics and risks.', 'b:Problem framing|c:Data sources|p:Model pipeline|g:Evaluation results|k:Risks and ethics|z:Deployment plan'],
      ['tech-cybersecurity', 'Cybersecurity Briefing', '🛡️', 'neon', 'Threat landscape, incidents, controls and action plan', 'Cybersecurity briefing: threat landscape, recent incidents, risk assessment, controls in place, gaps, action plan.', 'b:Threat landscape|s:Incidents this period|x:Risk assessment|c:Controls in place|k:Gaps|z:Action plan'],
      ['tech-cloud-migration', 'Cloud Migration Plan', '☁️', 'ocean', 'Current state, target architecture, phases, cost and risks', 'Cloud migration: current state, drivers, target architecture, migration phases, cost comparison, risks, timeline.', 'b:Why migrate|2:Current vs target state|t:Migration phases|x:Cost comparison|k:Risks and mitigation|z:Timeline and owners'],
      ['tech-product-demo', 'Tech Product Demo', '💻', 'slate', 'Feature walk-through with how it works and integrations', 'Product demo: problem, feature walk-through, how it works, integrations, performance, pricing, try it.', 'b:The problem|r:Feature walk-through|p:How it works|c:Integrations|s:Performance|z:Try it'],
      ['tech-api', 'API Overview', '🔌', 'minimal', 'Endpoints, authentication, examples and rate limits', 'API overview for developers: use cases, authentication, key endpoints, request/response examples, errors, rate limits.', 'c:Use cases|p:Authentication flow|x:Key endpoints|b:Example request|k:Errors and rate limits|z:Docs and support'],
      ['tech-data-analytics', 'Data Analytics Report', '📉', 'corporate', 'Questions, data, analysis, insights and recommendations', 'Data analytics report: business questions, data sources, method, charts with one insight each, recommendations.', 'b:Business questions|c:Data sources|g:Insight one|g:Insight two|n:Recommendations|z:Next analysis'],
      ['tech-devops', 'DevOps Pipeline', '🔁', 'chalk', 'CI/CD stages, tooling, metrics and improvements', 'DevOps pipeline: current pipeline, stages, tooling, DORA metrics, bottlenecks, improvement roadmap.', 'p:Pipeline stages|c:Tooling|s:DORA metrics|k:Bottlenecks|t:Improvement roadmap|z:Questions'],
      ['tech-sprint-review', 'Sprint Review', '🏃', 'vibrant', 'Sprint goal, completed work, demo, metrics and next sprint', 'Sprint review: sprint goal, completed stories, demo, velocity, what carried over, next sprint goal.', 'k:Sprint goal|c:Completed work|r:Demo|g:Velocity|2:Done vs carried over|z:Next sprint'],
    ],
  },
  {
    category: 'Professional', image: 'professional workspace minimal',
    guide: 'Professional presentation: clean and restrained, strong typography, max 3–4 bullets per slide, generous white space.',
    entries: [
      ['pro-keynote', 'Keynote Talk', '🎙️', 'minimal', 'Big-idea keynote with few words and strong statements', 'Keynote: one big idea, a story arc, very few words per slide, powerful statements and quotes.', 'f:[The big idea]|h:Chapter one|q:[A line to remember]|s:[A striking number]|h:Chapter two|z:[Final thought]'],
      ['pro-conference', 'Conference Talk', '🎟️', 'executive', 'Talk for an industry conference with insights and takeaways', 'Conference talk: speaker intro, the problem in the industry, insights, case example, takeaways, contact.', 'l:About the speaker|b:The industry challenge|c:Three insights|r:Case example|n:Takeaways|z:Let’s connect'],
      ['pro-webinar', 'Webinar', '🖥️', 'ocean', 'Webinar flow with agenda, teaching sections, poll and Q&A', 'Webinar: welcome, agenda, teaching sections, poll/interaction, case, offer or next step, Q&A.', 'n:Agenda|b:Section one|c:Key ideas|k:Quick poll|r:Example|z:Q&A'],
      ['pro-onboarding', 'Employee Onboarding', '👋', 'forest', 'Welcome, company, culture, tools and first 30 days', 'Employee onboarding: welcome, company story, values and culture, team structure, tools, first-30-days plan, contacts.', 'f:Welcome to the team|q:Our mission|c:Our values|b:Tools you’ll use|t:Your first 30 days|z:Who to ask'],
      ['pro-policy', 'Policy Update', '📜', 'corporate', 'What is changing, why, who is affected and when', 'Policy update: what is changing, why, who is affected, effective date, what employees must do, FAQ.', 'b:What is changing|k:Why|c:Who is affected|t:Key dates|n:What you need to do|z:FAQ'],
      ['pro-interview', 'Job Interview Presentation', '💼', 'paper', 'Present yourself, your approach and a 90-day plan', 'Job interview presentation: about me, relevant experience, approach to the role, case/example, 30-60-90 day plan.', 'l:About me|c:Relevant experience|b:How I would approach the role|r:Example of my work|t:30-60-90 day plan|z:Thank you'],
      ['pro-all-hands', 'All-Hands Meeting', '🤝', 'aurora', 'Company-wide update with wins, metrics, people and Q&A', 'All-hands: company highlights, metrics, team wins, new joiners, priorities, open Q&A. Warm and inclusive.', 's:Company highlights|c:Team wins|l:Welcome new joiners|n:Priorities|q:Shout-outs|z:Open Q&A'],
      ['pro-training', 'Corporate Training', '🧑‍🏫', 'slate', 'Skills training with modules, practice and assessment', 'Corporate training: objectives, modules, key concepts, practice scenario, assessment, resources.', 'n:Learning objectives|t:Modules|c:Key concepts|r:Practice scenario|b:Assessment|z:Resources'],
      ['pro-executive-brief', 'Executive Briefing', '📌', 'onyx', 'One-page style briefing: situation, options and decision', 'Executive briefing: bottom line up front, situation, options with pros/cons, recommendation, decision required.', 'k:Bottom line|b:Situation|x:Options|b:Recommendation|z:Decision required'],
    ],
  },
  {
    category: 'Creative', image: 'creative colorful studio art',
    guide: 'Creative presentation: tell a story with evocative headlines, big images and few words; vary layouts so consecutive slides look different.',
    entries: [
      ['creative-photography', 'Photography Portfolio', '📷', 'onyx', 'Full-bleed photos, series stories and the photographer', 'Photography portfolio: full-bleed images, one series per section, short captions, about the photographer, contact.', 'f:[Series one]|f:[Series two]|l:About the photographer|c:Services|q:Client words|z:Book a shoot'],
      ['creative-storytelling', 'Storytelling Deck', '📖', 'sunset', 'Hero, conflict, turning point and resolution', 'Storytelling deck: set the scene, the hero, the conflict, the turning point, the resolution, the moral.', 'f:Once upon a time|l:The hero|k:The conflict|r:The turning point|q:The resolution|z:The moral'],
      ['creative-moodboard', 'Mood Board', '🧩', 'rose', 'Visual direction: colours, textures, references and keywords', 'Mood board: concept keywords, visual references, colour palette, textures, typography mood, direction summary.', 'q:[Concept in one line]|f:Visual direction|c:Keywords|l:Colour and texture|r:References|z:Direction summary'],
      ['creative-event', 'Event Plan', '🎉', 'vibrant', 'Concept, venue, schedule, budget and team for an event', 'Event plan: concept, audience, venue, run of show, budget, team roles, promotion.', 'f:[Event name]|b:Concept and audience|t:Run of show|x:Budget|c:Team roles|z:See you there'],
      ['creative-fashion', 'Fashion Lookbook', '👗', 'minimal', 'Collection story, looks, materials and pricing', 'Fashion lookbook: collection story, inspiration, looks one per slide, materials, sizes and pricing.', 'f:[Collection name]|q:Inspiration|r:Look one|l:Look two|c:Materials|z:Shop the collection'],
      ['creative-travel', 'Travel Story', '✈️', 'ocean', 'Destinations, itinerary, highlights and tips', 'Travel story: the journey, itinerary map/timeline, highlights per destination, food, tips, memories.', 'f:[Destination]|t:Itinerary|r:Highlight|c:Food to try|n:Travel tips|z:Until next time'],
      ['creative-music', 'Music / Band Profile', '🎸', 'neon', 'Artist bio, releases, shows and booking info', 'Music artist/band profile: bio, sound, releases, live shows, audience stats, press quotes, booking.', 'f:[Artist name]|l:Our story|c:Releases|t:Upcoming shows|q:Press|z:Booking'],
      ['creative-film-pitch', 'Film Pitch', '🎬', 'midnight', 'Logline, story, characters, tone and production plan', 'Film pitch: logline, synopsis, characters, tone and references, production plan, budget, team.', 'q:[Logline]|f:Synopsis|c:Characters|r:Tone and references|t:Production plan|z:Join us'],
      ['creative-exhibition', 'Art Exhibition', '🖼️', 'paper', 'Curatorial statement, artworks, artist and visiting info', 'Art exhibition: curatorial statement, featured artworks one per slide, artist profile, events, visiting info.', 'q:Curatorial statement|f:[Artwork one]|l:[Artwork two]|r:The artist|t:Events|z:Visit'],
    ],
  },
  {
    category: 'Premium', image: 'luxury elegant dark gold',
    guide: 'Premium presentation: elegant, confident and exclusive — short refined headlines, generous spacing, few strong numbers.',
    entries: [
      ['premium-luxury-brand', 'Luxury Brand', '💎', 'onyx', 'Heritage, craftsmanship, collections and experience', 'Luxury brand: heritage, craftsmanship, signature collection, client experience, exclusivity, contact.', 'f:[Brand name]|q:Our heritage|r:Craftsmanship|c:Signature collection|s:[A defining number]|z:Private appointment'],
      ['premium-real-estate', 'Real Estate Showcase', '🏡', 'executive', 'Property highlights, location, amenities and pricing', 'Real estate showcase: hero image, location, property highlights, floor plans, amenities, pricing, viewing.', 'f:[Property name]|l:Location|c:Highlights|r:Amenities|x:Pricing and plans|z:Book a viewing'],
      ['premium-gala', 'Awards Gala', '🏆', 'royal', 'Award categories, nominees, winners and thank-yous', 'Awards gala: welcome, award categories, nominees, winners with a quote each, sponsors, thank you.', 'f:Welcome|h:[Award category]|c:Nominees|q:Winner|c:Our sponsors|z:Thank you'],
      ['premium-investor', 'Premium Investor Deck', '🥂', 'onyx', 'High-end investor deck with refined visuals and metrics', 'Premium investor deck: thesis, opportunity, portfolio/track record, returns, risk management, terms.', 'q:Investment thesis|s:The opportunity|c:Track record|g:Returns|k:Risk management|z:Terms'],
      ['premium-product-launch', 'Premium Product Reveal', '⌚', 'midnight', 'Reveal-style launch for a high-end product', 'Premium product reveal: teaser, the reveal, design details, materials, performance, price and availability.', 'f:[Teaser line]|r:The reveal|c:Design details|s:Performance|b:Materials|z:Availability'],
      ['premium-hotel', 'Hotel & Hospitality', '🏨', 'sand', 'Rooms, dining, experiences and packages', 'Hotel/hospitality deck: the property, rooms and suites, dining, experiences, events, packages, booking.', 'f:[Hotel name]|c:Rooms and suites|r:Dining|l:Experiences|x:Packages|z:Reserve'],
      ['premium-vip-event', 'VIP Event Invitation', '🎩', 'royal', 'Exclusive invitation with programme and guests', 'VIP event invitation: the invitation, the occasion, programme, special guests, dress code, RSVP.', 'f:You are invited|q:The occasion|t:Programme|c:Special guests|b:Dress code|z:RSVP'],
      ['premium-wealth', 'Wealth Management', '🏦', 'executive', 'Client goals, portfolio, allocation and review', 'Wealth management review: client goals, portfolio summary, asset allocation chart, performance, recommendations, next review.', 'b:Your goals|s:Portfolio summary|g:Asset allocation|g:Performance|n:Recommendations|z:Next review'],
      ['premium-architecture', 'Architecture Studio', '📐', 'minimal', 'Studio profile, projects, process and recognition', 'Architecture studio: philosophy, selected projects one per slide, design process, awards, contact.', 'q:Our philosophy|f:[Project one]|l:[Project two]|p:Design process|c:Recognition|z:Work with us'],
    ],
  },
  {
    category: 'Personal', image: 'personal lifestyle portrait',
    guide: 'Personal presentation: warm, first person, honest and specific; photos and short text.',
    entries: [
      ['personal-resume', 'Visual Resume', '📄', 'corporate', 'Experience, skills, education and achievements', 'Visual resume: profile summary, experience timeline, skills, education, achievements with numbers from the user, contact.', 'l:Profile|t:Experience|c:Skills|b:Education|s:Achievements|z:Contact'],
      ['personal-about-me', 'About Me', '🙋', 'vibrant', 'Who I am, what I love, my journey and goals', 'About me: introduction, my story, what I love, fun facts, my goals. Friendly and personal.', 'l:Hi, I’m [name]|t:My journey|c:What I love|n:Fun facts|b:My goals|z:Let’s connect'],
      ['personal-wedding', 'Wedding Story', '💍', 'rose', 'Our story, the big day schedule and thank-yous', 'Wedding presentation: how we met, our story timeline, the big day schedule, the people we love, thank you.', 'f:[Names]|t:Our story|r:How we met|t:The big day|c:Our people|z:Thank you'],
      ['personal-travel-diary', 'Travel Diary', '🧳', 'sand', 'Places visited, memories, photos and lessons', 'Travel diary: where I went, route, favourite places, food, people met, lessons, next trip.', 'f:[Trip name]|t:The route|r:Favourite place|c:Best moments|b:What I learned|z:Next adventure'],
      ['personal-vision', 'Personal Vision Board', '🌈', 'aurora', 'Goals by life area, habits and a yearly plan', 'Personal vision board: vision statement, goals by life area, habits, quarterly plan, motivation quote.', 'q:My vision|c:Goals by life area|b:Habits to build|t:This year’s plan|f:Why it matters|z:Let’s do this'],
      ['personal-birthday', 'Birthday Celebration', '🎂', 'vibrant', 'Photo memories, wishes and fun moments', 'Birthday celebration: big celebratory title, memories through the years, fun facts, wishes from friends.', 'f:Happy birthday [name]!|t:Through the years|c:Fun facts|q:Wishes|f:Best memories|z:Cheers!'],
      ['personal-family', 'Family Event', '👨‍👩‍👧', 'forest', 'Family reunion, anniversary or memorial slides', 'Family event: welcome, family tree or story, memories, the people, schedule of the day, thank you.', 'f:Welcome family|t:Our family story|c:The people|r:Memories|t:Today’s schedule|z:With love'],
      ['personal-intro', 'Self Introduction', '🤗', 'ocean', 'Short self introduction for a class, team or club', 'Self introduction: name and role, background, interests, strengths, what I hope to learn or contribute.', 'l:Hello!|b:My background|c:Interests|c:My strengths|b:What I hope to contribute|z:Nice to meet you'],
      ['personal-fitness', 'Fitness Journey', '💪', 'neon', 'Starting point, routine, progress and next goals', 'Fitness journey: starting point, goals, routine, nutrition, progress chart (user numbers only), lessons, next goal.', 'b:Where I started|c:My goals|t:Weekly routine|g:Progress|2:What worked and what didn’t|z:Next goal'],
    ],
  },
  {
    category: 'Report', image: 'report analytics charts',
    guide: 'Report presentation: factual and scannable — status first, charts with one insight each, risks and next steps.',
    entries: [
      ['report-monthly', 'Monthly Report', '🗓️', 'corporate', 'Month summary, KPIs, highlights, issues and plan', 'Monthly report: summary, KPIs vs target, highlights, issues, actions, plan for next month.', 's:Month summary|x:KPIs vs target|c:Highlights|k:Issues|n:Actions|z:Plan for next month'],
      ['report-annual', 'Annual Report', '📘', 'executive', 'Year overview, financials, milestones and outlook', 'Annual report: chair/CEO message, year overview, financial highlights, milestones, impact, outlook.', 'q:Message from the leadership|s:The year at a glance|g:Financial highlights|t:Milestones|c:Impact|z:Outlook'],
      ['report-research', 'Research Report', '🔬', 'paper', 'Objective, method, results, discussion and conclusion', 'Research report: objective, background, methodology, results with charts, discussion, limitations, conclusion.', 'b:Objective|b:Background|p:Methodology|g:Results|2:Discussion and limitations|z:Conclusion'],
      ['report-financial', 'Financial Report', '💰', 'slate', 'Revenue, costs, profit, cash flow and forecast', 'Financial report: P&L summary, revenue breakdown, costs, margin, cash flow, forecast, risks.', 's:Financial summary|g:Revenue breakdown|x:Costs|g:Cash flow|k:Risks|z:Forecast'],
      ['report-sales', 'Sales Report', '📈', 'ocean', 'Pipeline, wins, revenue by segment and forecast', 'Sales report: revenue vs target, pipeline, top wins, revenue by segment/region, lost-deal reasons, forecast.', 's:Revenue vs target|g:Pipeline|c:Top wins|x:By region|k:Why we lost deals|z:Forecast'],
      ['report-survey', 'Survey Results', '🗳️', 'vibrant', 'Respondents, key findings, charts and actions', 'Survey results: method and respondents, key findings each with a chart, quotes, actions.', 's:Respondents|g:Finding one|g:Finding two|q:What people said|n:Actions|z:Thank you'],
      ['report-case-study', 'Case Study', '📂', 'forest', 'Challenge, approach, solution and measurable results', 'Case study: client background, challenge, approach, solution, results with the user’s numbers, testimonial.', 'l:The client|k:The challenge|p:Our approach|r:The solution|s:Results|q:Testimonial|z:Learn more'],
      ['report-postmortem', 'Incident Post-mortem', '🧯', 'midnight', 'Timeline, impact, root cause and action items (blameless)', 'Blameless post-mortem: summary, impact, timeline, root cause, what went well, action items with owners.', 'k:Summary|s:Impact|t:Timeline|b:Root cause|2:What went well and what didn’t|z:Action items'],
      ['report-kpi', 'KPI Dashboard', '🎯', 'aurora', 'Scorecard of KPIs with trends and owners', 'KPI dashboard: scorecard, trend charts, red/amber/green status table, owners, actions.', 's:Scorecard|g:Trend one|g:Trend two|x:Status by KPI|n:Actions and owners|z:Next review'],
    ],
  },
  {
    category: 'Sales', image: 'sales handshake client meeting',
    guide: 'Sales presentation: customer-centred ("you"), benefits over features, proof, a clear next step.',
    entries: [
      ['sales-demo', 'Sales Demo', '🖱️', 'midnight', 'Pain, live demo moments, value and next step', 'Sales demo: customer pain, demo moments tied to pains, value and ROI, objections, next step.', 'b:Your challenges|r:Demo: [feature]|l:Demo: [feature]|s:Value for you|2:Common questions|z:Next step'],
      ['sales-kickoff', 'Sales Kickoff', '🔥', 'vibrant', 'Last year recap, targets, plays and motivation', 'Sales kickoff: last year recap, this year targets, territories, sales plays, enablement, recognition, rally.', 's:Last year|s:This year’s target|c:Sales plays|t:Enablement plan|q:Top performers|z:Let’s win'],
      ['sales-proposal', 'Client Proposal', '📑', 'executive', 'Tailored proposal: objectives, solution, plan and pricing', 'Client proposal: client objectives, proposed solution, scope, implementation plan, pricing, terms, next step.', 'b:Your objectives|r:Proposed solution|c:Scope|t:Implementation plan|x:Pricing|z:Next steps'],
      ['sales-pricing', 'Pricing Presentation', '🏷️', 'minimal', 'Packages, comparison, ROI and FAQ', 'Pricing presentation: value recap, packages, comparison table, add-ons, ROI, FAQ, how to buy.', 'b:What you get|x:Packages compared|c:Add-ons|s:Return on investment|n:FAQ|z:How to start'],
      ['sales-partner', 'Partnership Pitch', '🤝', 'forest', 'Shared opportunity, partnership model and joint plan', 'Partnership pitch: about us, shared opportunity, partnership model, value for both sides, joint plan, next step.', 'l:About us|b:The shared opportunity|2:Value for you and us|p:How it works|t:Joint plan|z:Let’s partner'],
      ['sales-renewal', 'Client Business Review', '🔄', 'corporate', 'Value delivered, usage, feedback and renewal plan', 'Client business review / renewal: goals recap, value delivered, usage, feedback, roadmap, renewal proposal.', 'b:Your goals|s:Value delivered|g:Usage|q:Your feedback|t:What’s coming|z:Renewal proposal'],
      ['sales-territory', 'Territory Plan', '🗺️', 'slate', 'Accounts, segments, targets and activity plan', 'Territory plan: territory overview, key accounts, segments, targets, activity plan, support needed.', 'b:Territory overview|x:Key accounts|c:Segments|s:Targets|t:Activity plan|z:Support needed'],
      ['sales-enterprise', 'Enterprise Solution', '🏢', 'onyx', 'Security, scale, integration and enterprise support', 'Enterprise solution pitch: business outcomes, platform overview, security and compliance, integrations, support, rollout.', 'c:Business outcomes|r:Platform overview|b:Security and compliance|c:Integrations|t:Rollout plan|z:Next steps'],
      ['sales-retail', 'Retail Product Pitch', '🛍️', 'sunset', 'Product range, margins, merchandising and promotion', 'Retail product pitch to a store/buyer: product range, customer demand, margins, merchandising, promotion support, order.', 'f:[Product range]|c:Bestsellers|s:Margins|r:Merchandising|b:Promotion support|z:Place an order'],
    ],
  },
];

/* ───────────── expansion into starter slides ───────────── */

const sl = (layout: Slide['layout'], title: string, blocks: Slide['blocks'] = [], extra: Partial<Slide> = {}): Slide => ({
  id: '', layout, title, blocks, speakerNotes: `Talk through: ${title}.`, image: null, ...extra,
});
const ph = (t: string) => `[${t}]`;
const ICONS = ['✨', '🎯', '🚀', '💡', '📌', '⭐'];

function slideFor(code: string, title: string, imgQuery: string, i: number): Slide {
  const img = { image: { query: `${imgQuery} ${title.replace(/[[\]]/g, '')}`.trim(), url: '', alt: title, credit: '' } };
  const cards = (n = 3) => [{ type: 'cards' as const, cards: Array.from({ length: n }, (_, k) => ({ icon: ICONS[(i + k) % ICONS.length], title: ph('Point'), text: ph('One line') })) }];
  switch (code) {
    case 'b': return sl('title-bullets', title, [{ type: 'bulletList', items: [ph('Key point'), ph('Key point'), ph('Key point')] }]);
    case 'n': return sl('title-bullets', title, [{ type: 'numberedList', items: [ph('First'), ph('Second'), ph('Third')] }]);
    case '2': return sl('two-column', title, [{ type: 'twoColumn', left: { heading: ph('Left heading'), items: [ph('Point'), ph('Point')] }, right: { heading: ph('Right heading'), items: [ph('Point'), ph('Point')] } }]);
    case 's': return sl('big-stat', title, [{ type: 'stat', value: ph('Number'), label: ph('What it measures') }, { type: 'stat', value: ph('Number'), label: ph('What it measures') }]);
    case 'c': return sl('three-cards', title, cards());
    case 't': return sl('timeline', title, [{ type: 'timeline', steps: [{ label: ph('When'), text: ph('Milestone') }, { label: ph('When'), text: ph('Milestone') }, { label: ph('When'), text: ph('Milestone') }] }]);
    case 'p': return sl('timeline', title, [{ type: 'process', steps: [{ label: '1', text: ph('Step') }, { label: '2', text: ph('Step') }, { label: '3', text: ph('Step') }] }]);
    case 'x': return sl('comparison', title, [{ type: 'table', headers: ['', ph('Option A'), ph('Option B')], rows: [[ph('Criterion'), ph(' '), ph(' ')], [ph('Criterion'), ph(' '), ph(' ')]] }]);
    case 'q': return sl('quote', title, [{ type: 'quote', text: ph('A memorable line'), author: ph('Who said it') }]);
    case 'h': return sl('section-header', title, [], { subtitle: ph('One line') });
    case 'r': return sl('image-right', title, [{ type: 'bulletList', items: [ph('Point'), ph('Point'), ph('Point')] }], img);
    case 'l': return sl('image-left', title, [{ type: 'paragraph', text: ph('Two or three sentences') }], img);
    case 'f': return sl('full-bleed', title, [{ type: 'paragraph', text: ph('One strong sentence') }], img);
    case 'g': return sl('chart', title, [{ type: 'chart', chartType: i % 2 ? 'line' : 'bar', title: ph('Chart title'), labels: ['[A]', '[B]', '[C]', '[D]'], values: [1, 2, 3, 4] }, { type: 'callout', text: ph('Replace with your real numbers — one insight'), tone: 'info' }]);
    case 'k': return sl('title-bullets', title, [{ type: 'callout', text: ph('The one thing to know'), tone: 'warning' }, { type: 'bulletList', items: [ph('Detail'), ph('Detail')] }]);
    case 'z': return sl('closing', title, [{ type: 'paragraph', text: ph('Call to action · contact') }]);
    default: return sl('title-bullets', title, [{ type: 'bulletList', items: [ph('Point')] }]);
  }
}

export interface ExpandedTemplate {
  id: string; name: string; category: string; description: string; emoji: string; themeId: string; styleGuide: string; slides: Slide[];
}

export function catalogTemplates(): ExpandedTemplate[] {
  return CATALOG.flatMap((c) => c.entries.map(([id, name, emoji, themeId, description, focus, sections]) => {
    const parts = sections.split('|').map((p) => { const k = p.indexOf(':'); return { code: p.slice(0, k), title: p.slice(k + 1) }; });
    const layouts = [...new Set(parts.map((p) => slideFor(p.code, p.title, '', 0).layout))].join(', ');
    return {
      id, name, category: c.category, description, emoji, themeId,
      styleGuide: `${focus} ${c.guide} Favour these layouts: ${layouts}. Follow this slide flow where it fits the content: ${parts.map((p) => p.title.replace(/[[\]]/g, '')).join(' → ')}.`,
      slides: [
        sl('title', ph(`${name} title`), [], { subtitle: ph('Subtitle · presenter · date') }),
        ...parts.map((p, i) => slideFor(p.code, p.title, c.image, i)),
      ],
    };
  }));
}

/** Categories in display order (used to order the merged list). */
export const CATEGORY_ORDER = ['Business', 'Education', 'Marketing', 'Startup', 'Technology', 'Professional', 'Creative', 'Premium', 'Personal', 'Report', 'Sales'];
