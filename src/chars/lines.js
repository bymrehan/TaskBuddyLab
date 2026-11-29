/* Dialogue library. Pure data — no AI model, no network.
   Placeholders: {task} task title · {time} time left / overdue by · {name} speaker · {user} user's name (or "friend").
   Lines are grouped by trigger, then by role ("*" = any role). The picker in
   dialogue.js mixes role lines with shared lines, avoids recent repeats and
   honours cooldowns. hoverAgain lines are tiered by annoyance intensity. */

export const LINES = {
  greet: {
    "*": ["Hi {user}! Ready when you are.", "Oh hey, it's you!", "Morning crew, assemble!", "Let's make today a good one."],
    motivator: ["Big day? Small steps. Let's go!", "I stretched. I'm ready. Are you ready?", "Today has excellent task energy!"],
    joker: ["Welcome back! I only napped on the keyboard a little.", "Knock knock. Who's there? Your to-do list."],
    coach: ["Pick one thing. Begin.", "Clear mind, clear list. Shall we?"],
    sleepy: ["*yawn* …oh! Hello!", "Five more minutes… kidding. Hi!"],
    competitor: ["Scoreboard's at zero. Let's change that.", "Warm-up's over. Game time."],
    drama: ["At last, our hero returns!", "The stage is set. The tasks await!"],
    planner: ["Schedule loaded. Everything in its place.", "I sorted your day. Twice."],
    dreamer: ["Hello, you. It's a nice day for progress.", "I saved you a sunny spot."]
  },
  welcome: {
    "*": ["You're back! We missed you.", "Long time no see! Everything's right where you left it.", "Welcome back, {user}! We kept the lights on."],
    joker: ["You were gone so long I started a podcast.", "Welcome back! I only rearranged nothing. Probably."],
    sleepy: ["Oh! You're back! I was definitely not asleep.", "I dreamt you'd come back. And here you are!"],
    drama: ["You RETURN! The crowd goes wild!", "Days apart! An eternity! Welcome home!"],
    competitor: ["Back in the game! Let's make up for lost time."]
  },
  briefing: {
    "*": [
      "Heads up, {user}: {n} tasks on your plate today.",
      "{user}, you've got {n} things to do. Let's start with {task}!",
      "Quick briefing, {user}: {n} active tasks, {overdue} overdue.",
      "{n} tasks waiting, {user}. {task} looks like the one to beat!",
      "All clear, {user}! Nothing urgent. Enjoy the calm."
    ],
    motivator: ["{user}! {n} tasks stand between you and glory. First up: {task}!"],
    joker: ["{user}, the to-do list missed you. {n} items missed you, to be exact."],
    coach: ["{user}. {n} tasks. One at a time. Begin with {task}."],
    planner: ["{user}, I've ordered your {n} tasks by urgency. {task} is first."]
  },
  hover: {
    "*": ["Hi there!", "Oh, hello!", "That's me!", "Need something?", "*waves*"],
    motivator: ["High five? High five!", "You've got this!"],
    joker: ["Careful, I tickle.", "Boop. You've been booped."],
    coach: ["Focus on {task}.", "One step at a time."],
    sleepy: ["Mm? Oh, hi…", "*blinks slowly*"],
    competitor: ["Ready to win?", "Let's crush {task}!"],
    drama: ["You noticed me!", "A visitor! How wonderful!"],
    planner: ["{task} is on my list.", "Everything is on schedule."],
    dreamer: ["Hello, friend.", "You're doing lovely work."]
  },
  hoverAgain: {
    gentle: ["Hehe, hello again!", "We keep meeting like this!", "Still here, still cheering!"],
    playful: ["You hovered over me again! I have a job to do!", "Is my hair messy? Why do you keep checking?", "Okay, okay, I see you!", "Hover tax: one finished task, please.", "I'm working here! Ish."],
    sassy: ["Again?! I'm busy guarding {task}!", "Do I look like a button to you?", "If you hover once more I'm charging rent.", "Personal space! I'm a professional!", "That cursor is getting a reputation."]
  },
  click: {
    "*": ["Here's what I'm looking after.", "That's my task!", "Ta-da!", "Want to check on {task}?"],
    joker: ["Ow! Just kidding.", "You rang?"],
    sleepy: ["Huh? Oh! Your task, right."],
    drama: ["You chose ME!"]
  },
  created: {
    "*": ["New task? I'm on it!", "I'll look after {task}.", "Reporting for duty!", "Got it — {task}."],
    motivator: ["Ooh, a fresh task! Let's do this!", "{task}? Easy. We've got this!"],
    joker: ["{task}? I've seen worse. I've done worse.", "Signed up. No refunds."],
    coach: ["Noted. We'll give {task} our full attention.", "Good. Define it, then do it."],
    sleepy: ["Okay… {task}… I'll remember. Probably.", "I'll guard it. After a tiny nap."],
    competitor: ["{task}: challenge accepted.", "Another trophy to win!"],
    drama: ["A new quest! {task}! How thrilling!", "And so begins the saga of {task}…"],
    planner: ["Filed under: {task}. Perfect.", "Added, sorted, scheduled."],
    dreamer: ["{task}. That sounds nice to finish.", "I'll keep {task} safe for you."]
  },
  dueToday: {
    "*": ["{task} is due today.", "Today's the day for {task}.", "Just a heads-up: {task}, today."],
    coach: ["Today: {task}. Block some time."],
    planner: ["{task} is on today's schedule."]
  },
  dueSoon: {
    "*": ["Hey! Your task is almost due!", "Your deadline is getting closer. Let's move!", "{task} — {time} left!", "I believe in you, but that deadline doesn't wait!"],
    motivator: ["{time} left! You can totally do {task}!", "Final stretch! Let's finish {task}!"],
    joker: ["Are we doing {task} today, or should I start worrying?", "{time} left. Plenty of time to panic. Or work!", "Tick tock, the clock is not a joke. I am."],
    coach: ["{time} left. Close the other tabs.", "Breathe. Focus. {task}."],
    sleepy: ["I'm awake now! {task} is due in {time}!", "Even I can't sleep through this one: {time} left."],
    competitor: ["{time} on the clock! Sprint!", "Overtime is not an option. {time} left!"],
    drama: ["Only {time} remain! Oh, the suspense!", "The clock! The CLOCK! {task} awaits!"],
    planner: ["Schedule says: {task} in {time}.", "Right on time to start {task}. {time} left."],
    dreamer: ["Just {time} left for {task}. You've got this.", "Gently now — {task} is nearly due."]
  },
  imminent: {
    "*": ["{time} left for {task}!", "It's now or almost now!", "Quick! {task}!"],
    joker: ["This is fine. Everything is fine. {time} left.", "I'd hurry, but I'm just a drawing."],
    drama: ["The final moments approach!", "Hold me. {time} left!"],
    competitor: ["Last lap! GO GO GO!"],
    coach: ["Now. Only {task}."]
  },
  overdue: {
    "*": ["{task} slipped past its deadline.", "Oops — {task} is overdue.", "Still time to make it right!", "Hey! {task} is overdue!", "We missed the deadline. Let's get it done!", "I'm still waiting for you to finish {task}!", "{task} is not going to complete itself!", "Come on, let's clear {task}!"],
    motivator: ["Late is better than never! Let's finish {task}.", "No worries — let's knock out {task} now."],
    joker: ["{task} is overdue. I'm telling everyone it was my fault.", "Overdue by {time}. That's practically vintage.", "Deadline: missed. Comedy: delivered."],
    coach: ["It's overdue. Reschedule it or finish it now.", "Decide: do it, move it, or drop it."],
    sleepy: ["I napped and the deadline… also napped?", "Oh no. We both overslept on {task}."],
    competitor: ["We lost that round. Rematch?", "Overtime! Let's still take the win."],
    drama: ["Alas! {task}, forsaken by time!", "Overdue! The tragedy! The humanity!"],
    planner: ["{task} needs a new date.", "My schedule has a hole in it. {task}."],
    dreamer: ["It's okay. {task} can still get done.", "Missed it — but there's always now."]
  },
  complete: {
    "*": ["Finally! One task completed!", "Done and done!", "Yes! {task} is finished!", "Great work!"],
    motivator: ["YOU DID IT! Woohoo!", "That's the spirit! {task}: done!"],
    joker: ["Done? I had a whole joke ready about that.", "Look at you, finishing things like a pro."],
    coach: ["Well done. Next.", "Clean finish."],
    sleepy: ["Yay… *happy yawn*… done!", "Now I can nap with pride."],
    competitor: ["WINNER! {task} has been defeated!", "Point scored! Who's next?"],
    drama: ["Bravo! Bravissimo! A triumph!", "Standing ovation for {task}!"],
    planner: ["Checked off. Satisfying.", "{task}: archived with honours."],
    dreamer: ["Lovely. That feels good, doesn't it?", "One less thing to carry."]
  },
  groupComplete: {
    "*": ["We make a great team!", "Look at that progress!", "Party on the homepage!", "You're on a roll!"]
  },
  allDone: {
    "*": ["Everything's done! Take a break, you earned it.", "Clean slate! Celebration time!", "All clear! We're so proud of you."]
  },
  reopen: {
    "*": ["Back on the list? Okay!", "Round two for {task}!", "Reopened — I'm on it again."],
    joker: ["Ah, the sequel nobody asked for."],
    drama: ["It returns! Like all great villains!"]
  },
  snooze: {
    "*": ["Okay, I'll remind you again soon.", "A short break. I'll be back!", "Snoozed. I'm keeping an eye on it."],
    sleepy: ["Snooze? My favourite button!", "A fellow snoozer. Respect."],
    joker: ["Snooze it now, regret it later. Kidding! Mostly."],
    competitor: ["Timeout called. Back in the game soon."]
  },
  delete: {
    "*": ["Bye-bye, {task}!", "Off I go!", "See you around!"]
  },
  idle: {
    "*": ["La la la…", "*hums*", "Nice weather in here.", "Anyone want to finish a task?", "I wonder what's beyond the edge of the screen.", "This wallpaper never gets old.", "Stretch break! Join me."],
    motivator: ["I'm warming up for your next win!", "Your future self says thanks!"],
    joker: ["I'd tell you a time-management joke, but I'm late."],
    coach: ["Small progress is still progress."],
    sleepy: ["Zzz…", "*snore*"],
    competitor: ["Push-ups while we wait. 1… 2…"],
    drama: ["The silence… it's deafening!"],
    planner: ["Recounting the list. Still perfect."],
    dreamer: ["Look, a cloud shaped like a checkmark."]
  },
  empty: {
    "*": ["No tasks yet! Add one and I'll look after it.", "Nothing to do? Suspicious. Add a task!", "Give me a task and watch me work!"]
  }
};

/* Two-character exchanges for idle moments: [lineA, lineB]. */
export const CHATS = [
  ["Have you seen my sprout?", "It's on your head."],
  ["Race you across the screen!", "You're on!"],
  ["Do you think they'll finish today?", "I believe in them!"],
  ["Nice hat.", "Thanks, it's load-bearing."],
  ["I made a to-do list for my to-do list.", "Of course you did."],
  ["Deadlines are just suggestions.", "Please don't say that near the clock."],
  ["Coffee?", "Always."],
  ["What's your favourite task?", "The finished kind."],
  ["Is it break time?", "It's always break time somewhere."],
  ["We make a great team!", "The best!"],
  ["What's behind the search bar?", "Don't ask. We don't go there."],
  ["I flew over the bookmarks today.", "See anything good?"],
  ["This wallpaper is gorgeous.", "Right? Best view in the browser."],
  ["Shh… the user is concentrating.", "Then why are we talking?"],
  ["I counted all the characters in our cast.", "And?"],
  ["Thirty. There are thirty. I think."],
  ["Do fish get thirsty?", "Do we get paid?"],
  ["I dreamt I was a loading spinner.", "Nightmare fuel."],
  ["One day I'll touch the clock.", "It's right there. Go on."],
  ["I can't. It's… it's too high."]
];

/* Short voiced lines for system notifications (keeps factual text first). */
export const NOTIFY = {
  soon: { "*": ["Let's move!", "You've got this!"], joker: ["Tick tock!"], coach: ["Time to focus."], drama: ["The clock is ticking!"], competitor: ["Game time!"], sleepy: ["Even I'm awake for this."] },
  due: { "*": ["It's time!", "Now's the moment."], joker: ["Deadline o'clock!"], drama: ["The hour has come!"] },
  snooze: { "*": ["Snooze is over — ready?", "Back again!"] }
};
