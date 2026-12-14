(() => {
  "use strict";

  const WEIGHTS = Object.freeze({
    interest: 0.35,
    feedback: 0.25,
    novelty: 0.20,
    time: 0.10,
    diversity: 0.10
  });

  const DEFAULT_PROFILE = Object.freeze({
    interests: ["movies", "food", "competition"],
    mood: "playful",
    duration: 5,
    avoidDeep: true,
    filterRecent: true
  });

  const RECENTLY_PLAYED = new Set([
    "this-or-that",
    "deep-conversation"
  ]);

  const CANDIDATES = Object.freeze([
    {
      id: "movie-guess",
      title: "Movie-night guessing game",
      type: "Playful competition",
      template: "guess_my_partner",
      topics: ["movies", "competition"],
      moods: ["playful", "competitive", "romantic"],
      minutes: 5,
      feedback: 0.88,
      novelty: 0.92,
      diversity: 0.84,
      recentKey: "movie-guess",
      summary: "Guess each other's movie picks and playful plot twists."
    },
    {
      id: "food-picks",
      title: "Snack-time showdown",
      type: "This-or-that",
      template: "this_or_that",
      topics: ["food", "competition"],
      moods: ["playful", "competitive"],
      minutes: 4,
      feedback: 0.82,
      novelty: 0.74,
      diversity: 0.72,
      recentKey: "this-or-that",
      summary: "Make quick food choices and see how often your tastes match."
    },
    {
      id: "our-story",
      title: "Our story, one line at a time",
      type: "Creative collaboration",
      template: "our_story",
      topics: ["stories", "romantic"],
      moods: ["creative", "romantic", "playful"],
      minutes: 7,
      feedback: 0.80,
      novelty: 0.95,
      diversity: 0.94,
      recentKey: "our-story",
      summary: "Build a tiny shared story with surprising prompts."
    },
    {
      id: "music-memories",
      title: "Soundtrack of us",
      type: "Memory and music",
      template: "daily_questions",
      topics: ["music", "romantic"],
      moods: ["romantic", "thoughtful", "creative"],
      minutes: 6,
      feedback: 0.76,
      novelty: 0.90,
      diversity: 0.91,
      recentKey: "music-memories",
      summary: "Choose songs for little moments in your relationship."
    },
    {
      id: "deep-conversation",
      title: "A deeper conversation",
      type: "Reflective questions",
      template: "daily_questions",
      topics: ["stories", "romantic"],
      moods: ["thoughtful", "romantic"],
      minutes: 12,
      feedback: 0.46,
      novelty: 0.68,
      diversity: 0.55,
      recentKey: "deep-conversation",
      deep: true,
      summary: "Long-form questions for a reflective evening."
    },
    {
      id: "travel-dream",
      title: "Plan an imaginary escape",
      type: "Dream trip",
      template: "our_story",
      topics: ["travel", "creative"],
      moods: ["creative", "romantic", "playful"],
      minutes: 8,
      feedback: 0.72,
      novelty: 0.93,
      diversity: 0.96,
      recentKey: "travel-dream",
      summary: "Invent a dream day away and make decisions together."
    },
    {
      id: "quick-sync",
      title: "Same-page sprint",
      type: "Fast matching game",
      template: "same_page",
      topics: ["competition", "movies", "food"],
      moods: ["playful", "competitive"],
      minutes: 3,
      feedback: 0.84,
      novelty: 0.64,
      diversity: 0.66,
      recentKey: "same-page-sprint",
      summary: "Answer together and discover where your choices match."
    }
  ]);

  const form = document.querySelector("#dgp-profile-form");
  const durationInput = document.querySelector("#dgp-duration");
  const durationOutput = document.querySelector("#dgp-duration-output");
  const resultsContainer = document.querySelector("#dgp-results");
  const bestTitle = document.querySelector("#dgp-best-fit-title");
  const bestDesc = document.querySelector("#dgp-best-fit-desc");
  const resetButton = document.querySelector("#dgp-reset-demo");

  if (!form || !durationInput || !resultsContainer) {
    return;
  }

  const clamp = (value, min = 0, max = 1) =>
    Math.min(max, Math.max(min, value));

  function getProfile() {
    const interests = [
      ...form.querySelectorAll('input[name="interest"]:checked')
    ].map(input => input.value);

    return {
      interests,
      mood: document.querySelector("#dgp-mood").value,
      duration: Number(durationInput.value),
      avoidDeep: document.querySelector("#dgp-avoid-deep").checked,
      filterRecent: document.querySelector("#dgp-filter-repeat").checked
    };
  }

  function scoreCandidate(candidate, profile) {
    const overlap = candidate.topics.filter(topic =>
      profile.interests.includes(topic)
    ).length;

    const interest = profile.interests.length
      ? clamp(overlap / Math.min(2, candidate.topics.length || 1))
      : 0.5;

    const moodScore = candidate.moods.includes(profile.mood)
      ? 1
      : 0.42;

    const feedback = clamp(
      candidate.feedback * 0.82 + moodScore * 0.18
    );

    const timeDifference = Math.abs(
      candidate.minutes - profile.duration
    );

    const time = clamp(
      1 - timeDifference / Math.max(6, profile.duration)
    );

    const noveltyPenalty =
      profile.filterRecent &&
      RECENTLY_PLAYED.has(candidate.recentKey)
        ? 0.35
        : 0;

    const novelty = clamp(candidate.novelty - noveltyPenalty);

    const diversity = clamp(
      candidate.diversity * 0.7 +
      (overlap > 0 ? 0.3 : 0.12)
    );

    const score =
      interest * WEIGHTS.interest +
      feedback * WEIGHTS.feedback +
      novelty * WEIGHTS.novelty +
      time * WEIGHTS.time +
      diversity * WEIGHTS.diversity;

    return {
      ...candidate,
      factors: {
        interest,
        feedback,
        novelty,
        time,
        diversity
      },
      score: clamp(score)
    };
  }

  function recommendationNote(candidate, profile) {
    if (!candidate) {
      return "Try selecting an interest or relaxing a filter.";
    }

    const sharedTopics = candidate.topics.filter(topic =>
      profile.interests.includes(topic)
    );

    const reasons = [];

    if (sharedTopics.length) {
      reasons.push(`matches ${sharedTopics.join(" and ")}`);
    }

    if (candidate.moods.includes(profile.mood)) {
      reasons.push(`fits a ${profile.mood} mood`);
    }

    if (Math.abs(candidate.minutes - profile.duration) <= 2) {
      reasons.push("fits the available time");
    }

    if (reasons.length) {
      return `This concept ranks well because it ${reasons.join(", ")}.`;
    }

    return "This concept offers variety against the current profile.";
  }

  function renderResults() {
    const profile = getProfile();

    durationOutput.value = `${profile.duration} minutes`;
    durationOutput.textContent = durationOutput.value;

    const eligible = CANDIDATES
      .filter(candidate => {
        if (candidate.enabled === false) return false;
        if (profile.avoidDeep && candidate.deep) return false;

        if (
          profile.filterRecent &&
          RECENTLY_PLAYED.has(candidate.recentKey)
        ) {
          return false;
        }

        return true;
      })
      .map(candidate => scoreCandidate(candidate, profile))
      .sort((a, b) => b.score - a.score);

    if (!eligible.length) {
      resultsContainer.textContent =
        "No sample concepts match these restrictions.";

      bestTitle.textContent = "No eligible sample concept";
      bestDesc.textContent = recommendationNote(null, profile);
      return;
    }

    resultsContainer.replaceChildren();

    eligible.slice(0, 4).forEach((candidate, index) => {
      const pct = Math.round(candidate.score * 100);

      const item = document.createElement("article");
      item.className = "dgp-result-item";

      const top = document.createElement("div");
      top.className = "dgp-result-top";

      const title = document.createElement("div");
      title.className = "dgp-result-title";

      const rank = document.createElement("span");
      rank.className = "dgp-result-rank";
      rank.textContent = String(index + 1);

      const name = document.createElement("span");
      name.textContent = candidate.title;

      title.append(rank, name);

      const score = document.createElement("span");
      score.className = "dgp-result-score";
      score.textContent = `${pct}/100`;

      top.append(title, score);

      const meta = document.createElement("div");
      meta.className = "dgp-result-meta";

      const type = document.createElement("span");
      type.textContent = candidate.type;

      const duration = document.createElement("span");
      duration.textContent = `${candidate.minutes} min`;

      meta.append(type, duration);

      const bar = document.createElement("div");
      bar.className = "dgp-result-bar";

      const fill = document.createElement("span");
      fill.style.width = `${pct}%`;
      bar.append(fill);

      item.append(top, meta, bar);
      resultsContainer.append(item);
    });

    const best = eligible[0];
    bestTitle.textContent = best.title;
    bestDesc.textContent = recommendationNote(best, profile);
  }

  function resetDemo() {
    form.querySelectorAll('input[name="interest"]').forEach(input => {
      input.checked = DEFAULT_PROFILE.interests.includes(input.value);
    });

    document.querySelector("#dgp-mood").value =
      DEFAULT_PROFILE.mood;

    durationInput.value = String(DEFAULT_PROFILE.duration);

    document.querySelector("#dgp-avoid-deep").checked =
      DEFAULT_PROFILE.avoidDeep;

    document.querySelector("#dgp-filter-repeat").checked =
      DEFAULT_PROFILE.filterRecent;

    renderResults();
  }

  form.addEventListener("change", renderResults);
  durationInput.addEventListener("input", renderResults);
  resetButton?.addEventListener("click", resetDemo);

  renderResults();
})();
