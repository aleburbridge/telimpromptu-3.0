import { awardsShowSegments } from "./awards-show";
import { legacySegments } from "./legacy-segments";
import { PromptObject, Segment } from "./types";

export const segmentTags = {
  introduction: "introduction",
  segment: "segment",
  closing: "closing",
};

const openingReport = { label: "Opening report", promptId: "broadcast-opening-report" };
const openingQuestion = { label: "Opening question", promptId: "broadcast-opening-question" };
const whoseMom: PromptObject = { id: "whose-mom", type: "player", description: "Whose mom is calling?" };
const momInterviewId = "crime-mother";

const openings: Segment[] = [
  {
    id: "intro-2-v3",
    name: "Top Story",
    lines: [
      { speaker: "Host", content: "This is Telimpromptu News. I'm {@host}." },
      { speaker: "Cohost", content: "And I'm {@cohost}. Our top story tonight: {#headline}." },
    ],
  },
  {
    id: "intro-3-v3",
    name: "The Latest at the News Desk",
    lines: [
      { speaker: "Cohost", content: "You're watching Telimpromptu News. I'm {@cohost}." },
      { speaker: "Host", content: "I'm {@host}. We begin with the latest on this story: {#headline}." },
    ],
  },
  {
    id: "intro-4-v3",
    name: "Tonight’s Headline",
    lines: [
      { speaker: "Host", content: "Good evening. I'm {@host}." },
      { speaker: "Cohost", content: "I'm {@cohost}. Here's tonight's headline: {#headline}." },
    ],
  },
  {
    id: "intro-host-opinion-v3",
    name: "The Opening Briefing",
    lines: [
      { speaker: "Host", content: "Welcome to Telimpromptu News. I'm {@host}, here with {@cohost}." },
      { speaker: "Cohost", content: "Here's the story we've been following: {#headline}." },
    ],
  },
].map(({ id, name, lines }) => ({
  id,
  name,
  tag: segmentTags.introduction,
  topic: "any",
  lines: [
    ...lines,
    { speaker: "Host", content: "{!broadcast-opening-report}" },
    { speaker: "Cohost", content: "{!broadcast-opening-question}" },
  ],
  prompts: [
    {
      id: openingReport.promptId,
      description: "Add one concrete fact to “{#headline}” that the rest of the broadcast can build on. Write one complete sentence as a news anchor, with a specific person, object, or event.",
    },
    {
      id: openingQuestion.promptId,
      context: [openingReport],
      description: "What does the opening report leave the audience wondering? Ask one specific question that the broadcast can answer by the end.",
    },
  ],
}));

interface Interview {
  id: string;
  name: string;
  topic: string;
  role: string;
  introduction: string;
  question: string;
  answer: string;
}

function interview({ id, name, topic, role, introduction, question, answer }: Interview): Segment {
  const questionId = `${id}-question`;
  const updateId = `${id}-update`;
  const isCaller = role === "mother";
  return {
    id: `${id}-v3`,
    name,
    tag: segmentTags.segment,
    topic,
    continuity: { followUpId: updateId, updateId },
    lines: [
      { speaker: "Cohost", content: introduction },
      { speaker: "Host", content: `{!${questionId}}` },
      { speaker: role, content: `{!${updateId}}` },
    ],
    prompts: [
      ...(isCaller ? [whoseMom] : []),
      {
        id: questionId,
        context: [openingReport],
        description: question + " Use a specific detail from the opening report and leave the facts for the guest to supply.",
      },
      {
        id: updateId,
        context: [openingReport, openingQuestion, { label: "Interview question", promptId: questionId }],
        description: answer + " Answer the interview question in one or two sentences. If there's a latest update, explain, check, or build on one detail from it. Keep earlier facts consistent.",
      },
    ],
  };
}

const interviews = [
  interview({
    id: "fieldreporter-1", name: "Live at the Scene", topic: "any", role: "fieldreporter",
    introduction: "Let's go to {@fieldreporter} at the scene.",
    question: "Ask the field reporter what they can see that might explain part of the story.",
    answer: "You're reporting from the scene. Describe something visible that helps explain what has happened.",
  }),
  interview({
    id: "guestexpert-1", name: "Expert Demonstration", topic: "any", role: "guestexpert",
    introduction: "We've asked {@guestexpert} to show us how this works.",
    question: "Ask the expert to demonstrate a process or action from the report.",
    answer: "Explain what the demonstration reveals. If you want the performer to mime something, include one simple action in square brackets.",
  }),
  interview({
    id: "guestexpert-2", name: "The Expert Checks an Assumption", topic: "any", role: "guestexpert",
    introduction: "Let's bring in our guest expert, {@guestexpert}.",
    question: "Ask the expert how they would test an assumption viewers might make after hearing the report.",
    answer: "Explain how you'd test the assumption and what your test would reveal about this story.",
  }),
  interview({
    id: momInterviewId, name: "Mom Calls the News Desk", topic: "any", role: "mother",
    introduction: "We have {!whose-mom}'s mom on the line.",
    question: "Ask the caller how the story has affected people where she's calling from.",
    answer: "You're {!whose-mom}'s mom. Give a firsthand update and address something in the story you want them to know.",
  }),
  interview({
    id: "bystander-1", name: "A Bystander Steps In", topic: "any", role: "bystander",
    introduction: "Joining us is {@bystander}, who was there.",
    question: "Ask the bystander when they realized the event was affecting them personally.",
    answer: "Describe the moment you realized you were involved and what you did in response.",
  }),
  interview({
    id: "expert-specialized", name: "A Specialist’s Advice", topic: "any", role: "expert",
    introduction: "We've asked specialist {@expert} what people should do.",
    question: "Ask the specialist what someone affected by the story needs to watch for.",
    answer: "Identify a sign that matters in this situation and tell viewers how to respond if they see it.",
  }),
  interview({
    id: "crime-1", name: "The Eyewitness Account", topic: "crime", role: "witness",
    introduction: "We're joined by eyewitness {@witness}.",
    question: "Ask the witness to fill in one gap in the timeline.",
    answer: "Describe what you saw or heard and how it fills that gap. Speak only to what you could have observed.",
  }),
  interview({
    id: "crime-2", name: "The Detective Follows a Clue", topic: "crime", role: "detective",
    introduction: "Detective {@detective} joins us with an update on the investigation.",
    question: "Ask the detective what clue could help narrow down how the incident happened.",
    answer: "Describe a clue from the investigation and explain what it points to.",
  }),
  interview({
    id: "crime-3", name: "The Criminologist Tests a Theory", topic: "crime", role: "criminologist",
    introduction: "We've asked criminologist {@criminologist} to look at what we know.",
    question: "Ask the criminologist what the known facts suggest about the motive.",
    answer: "Give a theory of the motive and point to one established detail that supports it.",
  }),
  interview({
    id: "crime-4", name: "The Person Behind the Incident", topic: "crime", role: "criminal",
    introduction: "{@criminal} has agreed to tell us what happened from their perspective.",
    question: "Ask what made the guest take part in the incident and leave them room to explain their role.",
    answer: "Say what you did and why. Account for a detail someone else has already reported.",
  }),
  interview({
    id: "prosecutor-1", name: "The Prosecution’s Evidence", topic: "crime", role: "prosecutor",
    introduction: "We're joined by prosecutor {@prosecutor}.",
    question: "Ask the prosecutor what would link a person to the incident in court.",
    answer: "Describe one item of evidence and explain how it connects to a detail in the case.",
  }),
  interview({
    id: "defense-1", name: "The Defense Responds", topic: "crime", role: "defense",
    introduction: "Let's hear from defense attorney {@defense}.",
    question: "Ask the defense how they would challenge a conclusion drawn from the report.",
    answer: "Offer an alternative explanation that fits the facts already established and say what would help verify it.",
  }),
  interview({
    id: "campaignstrategist-1", name: "The Campaign’s Next Move", topic: "politics", role: "campaignstrategist",
    introduction: "Joining us is campaign strategist {@campaignstrategist}.",
    question: "Ask what the campaign would do in response to a development in the report.",
    answer: "Make one concrete recommendation to the campaign and connect it to a development already on air.",
  }),
  interview({
    id: "politician-1", name: "A Campaign Promise", topic: "politics", role: "politician",
    introduction: "We're joined by {@politician} to respond to the report.",
    question: "Ask the politician for a specific commitment related to the report.",
    answer: "Make a commitment and explain the first step you would take to deliver it.",
  }),
  interview({
    id: "politicalcorrespondent-1", name: "Reaction on the Ground", topic: "politics", role: "politicalcorrespondent",
    introduction: "Let's turn to political correspondent {@politicalcorrespondent}.",
    question: "Ask the correspondent which part of the story people are reacting to.",
    answer: "Describe what people there are asking for and connect it to a specific part of the story.",
  }),
  interview({
    id: "guestexpert-politics-1", name: "An Expert’s Election Forecast", topic: "politics", role: "guestexpert",
    introduction: "Joining us to discuss the electoral impact is {@guestexpert}.",
    question: "Ask how one development in the report could change what voters do.",
    answer: "Make a prediction about the vote and explain which detail in the story supports it.",
  }),
  interview({
    id: "voter-1", name: "What a Voter Needs to Hear", topic: "politics", role: "voter",
    introduction: "We've asked voter {@voter} what would influence their decision.",
    question: "Ask which unresolved part of the story matters to the voter.",
    answer: "Explain how the story affects your decision and name what you need to hear before making up your mind.",
  }),
  interview({
    id: "pundit-1", name: "The Pundit’s Prediction", topic: "politics", role: "pundit",
    introduction: "Political commentator {@pundit} joins us now.",
    question: "Ask the commentator to predict one consequence of something in the report.",
    answer: "Make a specific prediction and explain what would show viewers that you're right.",
  }),
  interview({
    id: "advisor-1", name: "A Political Adviser’s Recommendation", topic: "politics", role: "advisor",
    introduction: "Let's put that to political adviser {@advisor}.",
    question: "Ask the adviser what decision they would prioritize given the report.",
    answer: "Recommend one action and explain which problem in the story it would address.",
  }),
  interview({
    id: "lobbyist-1", name: "The Lobbyist’s Proposal", topic: "politics", role: "lobbyist",
    introduction: "We've invited lobbyist {@lobbyist} to explain their position.",
    question: "Ask what change the lobbyist wants from the people making the decision.",
    answer: "Name a group you represent and propose a change that serves them in this situation.",
  }),
  interview({
    id: "analyst-1", name: "The Turning Point", topic: "sports", role: "analyst",
    introduction: "Let's go to analyst {@analyst} for a closer look.",
    question: "Ask the analyst to explain the effect of a moment in the report.",
    answer: "Identify a detail that changed the outcome or shifted momentum, and explain how it mattered.",
  }),
  interview({
    id: "coach-1", name: "The Coach Explains the Call", topic: "sports", role: "coach",
    introduction: "We're joined by coach {@coach}.",
    question: "Ask which coaching decision could explain something in the report.",
    answer: "Explain a decision you made and show how it affected something the audience already knows happened.",
  }),
  interview({
    id: "player-1", name: "From the Player’s Perspective", topic: "sports", role: "player",
    introduction: "{@player} joins us to talk about what it was like to be part of the story.",
    question: "Ask what the player noticed when a specific moment in the report was unfolding.",
    answer: "Describe what you noticed and what you decided to do about it.",
  }),
  interview({
    id: "fan-1", name: "A View from the Stands", topic: "sports", role: "fan",
    introduction: "We've asked {@fan} what it looked like from the stands.",
    question: "Ask what spectators saw or did that people following the story elsewhere would have missed.",
    answer: "Describe the crowd's reaction to a detail in the story and how that reaction changed what happened next.",
  }),
  interview({
    id: "referee-1", name: "The Referee Explains a Ruling", topic: "sports", role: "referee",
    introduction: "Referee {@referee} is here to explain the ruling.",
    question: "Ask what a rule or ruling had to do with a moment in the report.",
    answer: "Explain the ruling and point out a detail in the play that determined the call.",
  }),
  interview({
    id: "commentator-1", name: "The Call from the Booth", topic: "sports", role: "commentator",
    introduction: "Let's hear how commentator {@commentator} called it.",
    question: "Ask the commentator to bring a moment from the report to life for listeners who missed it.",
    answer: "Call the moment as it unfolds. Incorporate a detail from an earlier update in your play-by-play.",
  }),
  interview({
    id: "sportscaster-1", name: "An Update from the Field", topic: "sports", role: "sportscaster",
    introduction: "We're going to {@sportscaster} for an update from the field.",
    question: "Ask the sportscaster to follow up on a specific result or decision from the report.",
    answer: "Report one concrete development and explain what it changes for the people involved.",
  }),
  interview({
    id: "athlete-1", name: "The Athlete’s Preparation", topic: "sports", role: "athlete",
    introduction: "Let's ask {@athlete} how they prepared.",
    question: "Ask what kind of preparation could have made a difference during a moment in the report.",
    answer: "Describe a training choice and explain how it helped you do something the audience already heard about.",
  }),
  interview({
    id: "weather-forecast", name: "What the Forecast Shows", topic: "weather", role: "meteorologist",
    introduction: "Meteorologist {@meteorologist} has been tracking this for us.",
    question: "Ask what people can expect if a condition in the report continues.",
    answer: "Give a specific forecast and one practical instruction that follows from it.",
  }),
  interview({
    id: "weather-storm-chase", name: "Live from the Storm Chase", topic: "weather", role: "stormchaser",
    introduction: "Let's go to storm chaser {@stormchaser} for an update on the ground.",
    question: "Ask the storm chaser to verify a detail from the report from where they are now.",
    answer: "Say where you're observing from, what you can verify there, and how it changes what viewers should expect.",
  }),
];

const closingContext = [openingReport, openingQuestion];
const closingInstructions = "Answer the opening question with the latest facts. Bring back a specific detail from the opening or a guest response. If the answer is still uncertain, say what happens next and who will do it.";
const firstMomUpdate = { label: "Mom's first call", promptId: `${momInterviewId}-update` };
const momCallbackQuestion = { label: "Follow-up question", promptId: "broadcast-mom-callback-question" };
const momCallbackUpdate = { label: "Mom's new update", promptId: "broadcast-mom-callback-update" };

const closings: Segment[] = [
  {
    id: "closing-1-v3",
    name: "The Answer at the News Desk",
    tag: segmentTags.closing,
    topic: "any",
    continuity: { followUpId: "broadcast-signoff-answer" },
    lines: [
      { speaker: "Cohost", content: "Before we go, here's where the story stands." },
      { speaker: "Host", content: "{!broadcast-signoff-answer}" },
      { speaker: "Cohost", content: "Thanks for joining us. Good night." },
    ],
    prompts: [{
      id: "broadcast-signoff-answer",
      context: closingContext,
      description: "Write the anchor's closing update in one or two sentences. " + closingInstructions,
    }],
  },
  {
    id: "closing-2-v3",
    name: "What Happens Next",
    tag: segmentTags.closing,
    topic: "any",
    continuity: { followUpId: "broadcast-signoff-next" },
    lines: [
      { speaker: "Host", content: "One last update before we sign off." },
      { speaker: "Cohost", content: "{!broadcast-signoff-next}" },
      { speaker: "Host", content: "For Telimpromptu News, good night." },
    ],
    prompts: [{
      id: "broadcast-signoff-next",
      context: closingContext,
      description: "Give viewers a one- or two-sentence sign-off explaining what they can expect next. " + closingInstructions,
    }],
  },
  {
    id: "closing-mother-v3",
    name: "Mom Gets the Last Word",
    tag: segmentTags.closing,
    topic: "any",
    continuity: { followUpId: "broadcast-signoff-mom" },
    lines: [
      { speaker: "Host", content: "We'll leave you with one last call. We have {!whose-mom}'s mom on the line." },
      { speaker: "Cohost", content: "Thanks for watching." },
      { speaker: "mother", content: "{!broadcast-signoff-mom}" },
    ],
    prompts: [
      whoseMom,
      {
        id: "broadcast-signoff-mom",
        context: closingContext,
        description: "You're {!whose-mom}'s mom, and the anchors have asked you for the last word. Write one or two sentences in your own voice. " + closingInstructions,
      },
    ],
  },
  {
    id: "closing-mom-callback-v3",
    name: "Mom Calls Back",
    tag: segmentTags.closing,
    topic: "any",
    continuity: { requiredStoryId: `${momInterviewId}-v3` },
    lines: [
      { speaker: "Cohost", content: "We were about to sign off, but Mom's calling back." },
      { speaker: "Host", content: `{!${momCallbackQuestion.promptId}}` },
      { speaker: "mother", content: `{!${momCallbackUpdate.promptId}}` },
      { speaker: "Cohost", content: "Can we let you go this time?" },
      { speaker: "mother", content: "{!broadcast-mom-callback-reminder}" },
      { speaker: "Host", content: "And that really is our show. Good night." },
    ],
    prompts: [
      {
        id: momCallbackQuestion.promptId,
        context: [{ label: "Question from the first call", promptId: `${momInterviewId}-question` }, firstMomUpdate],
        description: "Ask Mom a short follow-up about a specific detail she mentioned on her first call. Ask what happened after she hung up.",
      },
      {
        id: momCallbackUpdate.promptId,
        context: [firstMomUpdate, momCallbackQuestion],
        description: "You're Mom, calling back. Answer the follow-up in one or two sentences. Build on what you told the anchors the first time by adding something you just found out.",
      },
      {
        id: "broadcast-mom-callback-reminder",
        context: [firstMomUpdate, momCallbackUpdate, { label: "Your child", promptId: "whose-mom" }],
        description: "Before you hang up, give your child a slightly embarrassing reminder. Address them directly in one sentence and tie the reminder to something from either call.",
      },
    ],
  },
];

export const currentSegments = [...openings, ...interviews, ...closings, ...awardsShowSegments];
export const segments = [...legacySegments, ...currentSegments];
