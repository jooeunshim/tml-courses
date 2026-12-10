// Course pages for Fall 2026.
//
// Each entry is keyed by "<Course Code>-<first section>", for example "MSTU 4133-001".
// Every field is optional. Leave a field out (or empty) and that part of the page is hidden.
//
//   instructorName : full name to show instead of the short name from the Excel file
//   instructorUrl  : link to the instructor's profile page
//   dates          : class meeting dates, if different from the semester dates in data/site.js
//   tagline        : one line shown under the course title
//   cover          : image shown at the top of the course page
//   syllabus       : { url, label }   link to a syllabus. For a PDF, upload it to assets/files/
//                    and use a relative path, e.g. { url: "assets/files/mstu-4133-syllabus.pdf" }
//   flyer          : { image, pdf }   flyer image shown on the page, optional PDF download
//   highlights     : [ { title, text } ]   up to 5 are shown
//   stories        : [ { title, text, photos: [ { src, alt } ] } ]
//                    a short title and one or two sentences, then photos in a row that scrolls
//                    sideways. Keep semesters and dates out of the text so photos can be reused.
//                    alt is a short description of the photo for screen readers.
//
// Photos go in assets/img/courses/<course-code>/ and are referenced by relative path.

window.MSTU.details["2026-fall"] = {

  "MSTU 4037-001": {
    instructorUrl: "",
    tagline: "Design, build, and test your own mobile app that takes on a real social or scientific issue. No prior coding experience needed.",
    cover: "assets/img/courses/mstu-4037/showcase-1.jpg",

    // syllabus: { url: "assets/files/mstu-4037-syllabus.pdf", label: "View syllabus" },

    highlights: [
      {
        title: "Start with App Inventor, then choose your tools",
        text: "You begin with App Inventor, a visual, block-based tool from MIT made for beginners, so you can focus on design and problem solving rather than syntax. As your project grows, you are free to move to other app development tools."
      },
      {
        title: "Technology as a tool for change",
        text: "Readings and discussion on socioscientific and sociopolitical issues, critical pedagogy, critical literacy in STEM and data, digital citizenship, place-based learning, and emerging tech such as AI and sensors."
      },
      {
        title: "App Studio, in pairs",
        text: "Move step by step from ideation and design rationale to pseudocode and paper prototypes, then field testing with real users, then a finished app with a storyboard."
      },
      {
        title: "Action Log",
        text: "Individual reflections that connect course readings to your own project, shared in a class forum where you build on each other's insights."
      },
      {
        title: "Final showcase",
        text: "Present your completed app to the class at the end of the semester and get feedback from peers and the instructor along the way through short progress presentations."
      }
    ],

    stories: [
      {
        title: "Final showcase",
        text: "Teams demonstrated their App Inventor projects to the class, walking classmates through live prototypes on phones and tablets.",
        photos: [
          { src: "assets/img/courses/mstu-4037/showcase-1.jpg", alt: "Four students gather around a laptop in front of a projected website about making AI's hidden energy use visible" },
          { src: "assets/img/courses/mstu-4037/showcase-4.jpg", alt: "A student demonstrates an app on a tablet while classmates watch, with the project website projected behind them" },
          { src: "assets/img/courses/mstu-4037/showcase-3.jpg", alt: "A tablet on a stand shows an app sign-in screen" },
          { src: "assets/img/courses/mstu-4037/showcase-5.jpg", alt: "Two students hold up laptops showing a food app and its podcast cover" },
          { src: "assets/img/courses/mstu-4037/showcase-2.jpg", alt: "Close-up of hands holding a phone running a prototype app while another student points at the screen" },
          { src: "assets/img/courses/mstu-4037/showcase-6.jpg", alt: "Students look over printed zines and posters laid out on a table next to a laptop and phone" }
        ]
      }
    ]
  },

  "MSTU 4083-002": {
    instructorUrl: "",
    tagline: "Learning experience design as a way of thinking. Frame a real learning problem, design for it, and defend your decisions with theory.",
    cover: "assets/img/courses/mstu-4083/snapstory-1.jpg",

    // syllabus: { url: "assets/files/mstu-4083-syllabus.pdf", label: "View syllabus" },

    highlights: [
      {
        title: "Design as a way of thinking",
        text: "Learning experience design is treated as a theory-informed, iterative practice of observing, framing, and responding to complex learning problems, not a step-by-step toolkit."
      },
      {
        title: "Four phases",
        text: "A meta-framework for design reasoning, then theoretical lenses (constructivism, cognition, metacognition, motivation, social learning), then data, ethics, and inclusion, then your own design stance."
      },
      {
        title: "Studio-based sessions",
        text: "Case studies, critique, and small design challenges prepared before class. Teams share project progress in class throughout the semester."
      },
      {
        title: "Midterm design document",
        text: "In groups, critically examine an existing learning experience design, infer what its designers considered, and propose creative improvements."
      },
      {
        title: "Final project with a real stakeholder",
        text: "Plan a mediated learning environment such as a mobile app, a blended model, or an online environment, documented through analysis, design, and demonstration phases."
      }
    ],

    stories: [
      {
        title: "Final project presentations",
        text: "Teams presented their learning environment plans to the class and then rotated through numbered tables, walking visiting classmates through their designs and collecting written feedback.",
        photos: [
          { src: "assets/img/courses/mstu-4083/pathly-1.jpg", alt: "Three students present in front of a projected onboarding screen for a college application app" },
          { src: "assets/img/courses/mstu-4083/snapstory-1.jpg", alt: "Four students hold printed brochures and a tablet in front of a projected design flow poster" },
          { src: "assets/img/courses/mstu-4083/snapstory-2.jpg", alt: "A hand holds a phone showing an app prototype" },
          { src: "assets/img/courses/mstu-4083/introduce-1.jpg", alt: "Two students hold laptops showing the analysis and design phases and an app's opening screen" },
          { src: "assets/img/courses/mstu-4083/introduce-3.jpg", alt: "A student explains a project to two classmates at a table" },
          { src: "assets/img/courses/mstu-4083/introduce-2.jpg", alt: "A laptop shows the opening screen of a practice experience" },
          { src: "assets/img/courses/mstu-4083/tables-1.jpg", alt: "Five students sit around a table with laptops and feedback sheets while one explains a design" },
          { src: "assets/img/courses/mstu-4083/tables-2.jpg", alt: "Students gather around a laptop and printed feedback sheets at a table" }
        ]
      }
    ]
  },

  "MSTU 4088-001": {
    highlights: [
      {
        title: "What counts as learning?",
        text: "Theories of learning are important to articulate because they render some people sensible and intelligent and others not. They are hard to articulate, but when we can foreground how learning is a social, cultural, and historical practice of participation we can begin to counter systematic inequalities built into our learning environments."
      },
      {
        title: "What counts as a technology?",
        text: "Technologies are not just electronic, digital tools. When we look at technologies as ways to represent ideas, we can start to see how technologies allow us to play with, express, and think about ideas in new ways."
      },
      {
        title: "Midterm Learning in the Wild Project",
        text: "In groups, critically examine how real people learn out in the wild, outside of traditionally sanctioned learning environments by applying theories of learning from class. Then using these contextualized descriptions of learning, propose a technology that might boost or mitigate challenges found in this real world learning environment."
      },
      {
        title: "Final Poster Presentation",
        text: "In small groups, present an academic poster that links theories of learning and design as if you were at a research conference. This project builds on the theoretically and contextly specific design work started in the midterm project and practiced throughout the semester."
      }
    ]
  },

  "MSTU 5199-005": {
    highlights: [
      {
        title: "How do we learn with our bodies?",
        text: "Theories of learning are important to articulate because they render some people sensible and intelligent and others not. And when embodiment is not a part of these theories we tend to forget about how learners feel, get comfortable, and express themselves in multimodal ways. This has dire consequences for who is left out of many learning environments."
      },
      {
        title: "How can we design to amplify the role of embodiment in learning?",
        text: "There are many ways we can learn to foreground the role of moving bodies in learning environments. For example we can play with the scale of ideas, from drawing squares on a piece of paper to making them on a football field, and sometimes that means changing our views of learning from what individuals can recite on their own to what groups can physically create together."
      },
      {
        title: "Midterm Embodied Learning in the Wild Project",
        text: "In groups, critically examine how real people use their bodies to learn out in the wild, outside of traditionally sanctioned learning environments. Apply theories of embodied learning from class to amplify the role of embodiment in this real life learning environment."
      },
      {
        title: "Final Exhibit or Experience",
        text: "In groups, design a museum exhibit or short experience for our class that demonstrates how we might recover embodiment in a specific learning environment. How can we get people to feel or experience the importance of embodied learning in places they might not consider embodied?"
      }
    ]
  },

  // "MSTU 4133-001": { tagline: "", highlights: [], stories: [] }

};
