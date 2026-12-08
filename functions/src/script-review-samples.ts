import { awardsShowTopic } from "./awards-show";

interface NewsSample {
  headline: string;
  report: string;
  question: string;
  answer: string;
  next: string;
  caller: string;
  detail: string;
  source: string;
}

function newsSample({ headline, report, question, answer, next, caller, detail, source }: NewsSample) {
  return {
    headline,
    responses: {
      "broadcast-opening-report": report,
      "broadcast-opening-question": question,
      "broadcast-signoff-answer": answer,
      "broadcast-signoff-next": next,
      "broadcast-signoff-mom": caller,
      "whose-mom": "host",

      "fieldreporter-1-question": `What can you see there that tells us more about ${detail}?`,
      "fieldreporter-1-update": `I've had a look at ${source}. It shows exactly when it happened, down to the minute.`,
      "guestexpert-1-question": `Can you show us what you'd look for if you were checking ${source} yourself?`,
      "guestexpert-1-update": "[Mime rewinding a recording.] Start at the time in the report and go back thirty seconds. That’s where I’d look for what set this in motion.",
      "guestexpert-2-question": `How would you test whether ${detail} was a coincidence?`,
      "guestexpert-2-update": `I'd check ${source} against an independent timeline. If the times match, we'd know what to go back and look at.`,
      "crime-mother-question": `How did people where you are find out about ${detail}?`,
      "crime-mother-update": "I heard it from the person who brought me the mail, and they heard it here first. If you air the update before the mail comes tomorrow, we can save everyone a trip.",
      "broadcast-mom-callback-question": "Did you hear anything else from the person who brought you the mail?",
      "broadcast-mom-callback-update": "They came back for a signature and asked me to leave the porch light on tomorrow so they can drop by for the update in person.",
      "broadcast-mom-callback-reminder": "Sweetheart, if they bring you something to sign, please stop signing it 'Chief Mail Inspector.'",
      "bystander-1-question": `When did you realize hearing about ${detail} was going to change your plans?`,
      "bystander-1-update": "I was going to go home, but somebody asked when I'd arrived. I had my parking receipt, so I stuck around to help pin down the time.",
      "expert-specialized-question": `What should someone who thinks they know more about ${detail} do?`,
      "expert-specialized-update": `Write down what you saw and when you saw it before you watch anyone else's account. That gives us a second source to check against ${source}.`,
    },
  };
}

export const reviewTopics = {
  other: newsSample({
    headline: "Library Book Returns After 63 Years",
    report: "The book came through the overnight returns slot with the original fine in exact change.",
    question: "Who returned the book after all these years?",
    answer: "The library traced the receipt in the envelope to the original borrower's family. His granddaughter returned the book and left the fine he’d set aside.",
    next: "The original borrower's granddaughter returned the book with his exact change. The library will display the envelope beside the book next week.",
    caller: "His granddaughter brought it back with his exact change. I hope you're taking notes, because the library is still waiting for your atlas.",
    detail: "the envelope with the exact change",
    source: "the returns-slot recording",
  }),
  crime: newsSample({
    headline: "City Hall’s Giant Brass Bell Vanishes Overnight",
    report: "A security camera caught a padded service cart leaving the bell tower just after midnight.",
    question: "Who moved the bell, and where is it now?",
    answer: "The cart went to the maintenance shed, where the crew has confirmed it has the bell. They took it down to fix the mounting bolts after a complaint about the noise.",
    next: "The maintenance crew has the bell in its shed. The city will check the work order before the crew puts it back up.",
    caller: "It's in the maintenance shed, and the crew is fixing it. Ask them to test it after breakfast this time.",
    detail: "the padded cart leaving the bell tower",
    source: "the bell tower security recording",
  }),
  politics: newsSample({
    headline: "City Council Proposes a Department of Naps",
    report: "The proposal cleared committee with funding for a single trial room in an existing city building.",
    question: "Where will the trial take place?",
    answer: "The council chose the unused office on the top floor of the municipal parking garage. The trial will run there for a month before the council votes on a permanent site.",
    next: "The municipal garage will host the first trial room. The council will open reservations once the garage staff have cleared out the spare parking meters.",
    caller: "It'll be in the old office above the municipal garage. I’m reserving the slot right before the next council meeting.",
    detail: "the one-room trial",
    source: "the committee hearing recording",
  }),
  sports: newsSample({
    headline: "The Otters Win Their First Championship in Overtime",
    report: "The winning shot clipped a clipboard hanging over the court with three seconds left.",
    question: "Why did the officials let the shot count?",
    answer: "The officials ruled the clipboard was still within the court boundary when it touched the ball. The basket and the Otters' title stand.",
    next: "The basket counted because the clipboard was inside the boundary. Before next season, officials will mark where benches can hang their equipment.",
    caller: "The shot counted because the clipboard was over the court. If it were mine I'd get the team to sign it before someone moves it.",
    detail: "the clipboard hit on the winning shot",
    source: "the sideline replay",
  }),
  weather: newsSample({
    headline: "A Cloud Has Been Following the Number 8 Bus All Morning",
    report: "The cloud stops raining whenever the Number 8 stops to pick up passengers.",
    question: "Will it stay with the bus when it reaches the end of the line?",
    answer: "The cloud left the Number 8 at the terminal and followed the connecting Number 12. Crews there are watching to see whether it does the same at the airport.",
    next: "At the terminal, the cloud transferred to the Number 12. Dispatch is sending the airport garage an update before that bus arrives.",
    caller: "It took the Number 12 at the depot. If you're meeting it at the airport, bring the umbrella I left in your car.",
    detail: "the break in the rain at each stop",
    source: "the bus’s exterior camera feed",
  }),
  [awardsShowTopic]: {
    headline: "the Golden Spatula Awards",
    responses: {
      "awards-judging-criterion": "The judges want to see a pancake flip that lands completely inside the pan.",
      "awards-bronze-name-v3": "Marty Flapjack",
      "awards-bronze-performance": "I used my library card when my spatula broke. I got the pancake back into the pan, but a little bit hung over the side.",
      "awards-bronze-result": "Marty earned credit for the flip, but the judges counted the edge hanging over the pan as a fault.",
      "awards-silver-name-v3": "Dottie Griddle",
      "awards-silver-performance": "I took a baking tray instead of a library card and got the whole pancake inside the pan. I just had to catch up to it first.",
      "awards-silver-result": "Look at the tape on the floor. Dottie landed the whole pancake, but had to step outside the marked station to get under it.",
      "awards-gold-name-v3": "Patty Stack",
      "awards-gold-performance": "Patty took one step back before the flip. The pancake came all the way down into the pan with both her feet still inside the tape.",
      "awards-gold-speech-v3": "Thank you to the baker who lent me her tray. She told me it only takes one step to catch a pancake, as long as you take it before the pancake leaves.",
      "awards-final-call": "The tape decided second and first, and both finishers used a tray. Tonight the difference was taking that step before the flip.",
    },
  },
};

export const reviewSampleResponses: Readonly<Record<string, string>> = {
  "crime-1-question": "What did you see between the last bell at midnight and the cart leaving the tower?",
  "crime-1-update": "I saw someone push the padded cart under the bell before they switched off the lights. I thought they were setting up for the morning crew.",
  "crime-2-question": "What clue tells you whether the person with the cart knew how to get the bell down?",
  "crime-2-update": "The mounting bolts were put back in their holes by hand after the bell came down. Whoever took it was planning to put it back.",
  "crime-3-question": "What does using a padded service cart suggest about the reason someone moved the bell?",
  "crime-3-update": "They took care not to scratch the bell. I'd look for someone who wanted it to stop ringing for a while and had a reason to keep it in working order.",
  "crime-4-question": "What led you to take the cart into the tower after midnight?",
  "crime-4-update": "I'm on the maintenance crew and we had a noise complaint. I waited for the midnight ringing to finish, then wheeled the bell down to the shed to look at the bolts.",
  "prosecutor-1-question": "What links the cart in the footage to someone with access to the tower?",
  "prosecutor-1-update": "The cart in the footage has the maintenance number on its handle. The sign-out book says who picked it up and which building they were sent to.",
  "defense-1-question": "How would you test whether taking the bell out on the cart was part of someone's job?",
  "defense-1-update": "Ask for the maintenance work order for that shift. If it lists loose bolts and a trip to the shed, it explains the cart and why they left after midnight.",

  "campaignstrategist-1-question": "With funding for only one trial room, how should the campaign decide where it goes?",
  "campaignstrategist-1-update": "I'd put it somewhere the city already staffs. If we use the old office in the municipal garage, we can pay for the trial without hiring a second attendant.",
  "politician-1-question": "Will you commit to a site while the city is still funding just one room?",
  "politician-1-update": "I'll put the old garage office forward for the trial. First I'll have the building staff check how many people it can hold at once.",
  "politicalcorrespondent-1-question": "What are people asking about the single room the committee approved?",
  "politicalcorrespondent-1-update": "The early-shift staff want it to open before sunrise. They say an existing building with an attendant already on duty would make that possible.",
  "guestexpert-politics-1-question": "How might the decision to start with one room change support for the plan?",
  "guestexpert-politics-1-update": "Voters who worried about the cost may give it a chance now. Support will depend on whether people can actually book time in the one room.",
  "voter-1-question": "What do you need to know before you support paying for the trial?",
  "voter-1-update": "Tell me when and where it opens. I'll back the trial if someone working the early shift can use it without leaving downtown.",
  "pundit-1-question": "What happens after the council opens its first trial room?",
  "pundit-1-update": "I expect we'll see a waiting list in the first week. The thing to watch is how many people rebook when they find out what's in the room.",
  "advisor-1-question": "What should the council decide first if it has funding for only one room?",
  "advisor-1-update": "First pick a building with someone already on staff. That keeps the whole budget from going to one person's night shift.",
  "lobbyist-1-question": "What should the council change before it chooses the site for the trial?",
  "lobbyist-1-update": "I represent the overnight city crews. Keep the room open before dawn and put it in a building they can already access with a work badge.",

  "analyst-1-question": "How did hitting the clipboard change where the ball came down?",
  "analyst-1-update": "It took the spin off the shot. There was just enough forward motion left for the ball to clear the front rim.",
  "coach-1-question": "What did you tell the team to do with only three seconds left?",
  "coach-1-update": "I told them to take the first open shot, even if they had to put it up from beside our bench. I didn't realize that brought my clipboard into play.",
  "player-1-question": "When did you notice the clipboard was in the path of the shot?",
  "player-1-update": "I saw it hanging over the line right after I let go. I called out for everyone to wait until the ball came down.",
  "fan-1-question": "How did the stands react when the ball hit the clipboard?",
  "fan-1-update": "The whole row stood up at once and somebody pointed to where it was hanging. That was the view I wanted the officials to check on the replay.",
  "referee-1-question": "What had to be true for the clipboard shot to count?",
  "referee-1-update": "The scoreboard camera shows the clipboard hanging over the court when it touched the ball. Under our arena rule, the ball was still in play.",
  "commentator-1-question": "Can you take us back to the last three seconds and call the winning shot?",
  "commentator-1-update": "Three seconds, shot up from beside the bench, off the clipboard. It drops through as the light goes on.",
  "sportscaster-1-question": "What's the latest on the officials' review of the clipboard shot?",
  "sportscaster-1-update": "The scorers have posted the final score after checking the sideline replay. The Otters are headed back onto the court for the trophy.",
  "athlete-1-question": "How did you prepare for having to take a shot in the last three seconds?",
  "athlete-1-update": "I practice getting the ball up from next to our bench with one step. That's what let me release it before time ran out.",

  "weather-forecast-question": "If the rain keeps stopping when the Number 8 stops, what should riders expect this afternoon?",
  "weather-forecast-update": "Expect dry boarding at each stop and rain once the bus pulls away. Give the terminal a little extra time while we see whether the cloud follows another route.",
  "weather-storm-chase-question": "From where you are at the terminal, can you see what happens when the Number 8 finishes its run?",
  "weather-storm-chase-update": "I'm watching from the Number 12 bay. The cloud lifted off the Number 8 as it parked and settled directly above the connecting bus.",
};
