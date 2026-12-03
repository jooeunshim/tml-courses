// Course pages for Fall 2026.
//
// Each entry is keyed by "<Course Code>-<first section>", for example "MSTU 4133-001".
// Every field is optional. Leave a field out (or empty) and that part of the page is hidden.
//
//   instructorName : full name to show instead of the short name from the Excel file
//   instructorUrl  : link to the instructor's profile page
//   dates          : class meeting dates
//   tagline        : one line shown under the course title
//   cover          : image shown at the top of the course page
//   syllabus       : { url, label }   link to a syllabus. For a PDF, upload it to assets/files/
//                    and use a relative path, e.g. { url: "assets/files/mstu-4133-syllabus.pdf" }
//   flyer          : { image, pdf }   flyer image shown on the page, optional PDF download
//   highlights     : [ { title, text } ]
//   stories        : [ { title, term, text, photos: [ { src, alt, caption } ] } ]
//
// Photos go in assets/img/courses/<course-code>/ and are referenced by relative path.

window.MSTU.details["2026-fall"] = {

  "MSTU 4037-001": {
    instructorName: "Jooeun Shim",
    instructorUrl: "",
    tagline: "Design, build, and test your own mobile app that takes on a real social or scientific issue. No prior coding experience needed.",
    cover: "assets/img/courses/mstu-4037/showcase-1.jpg",

    // syllabus: { url: "assets/files/mstu-4037-fall-2026-syllabus.pdf", label: "View syllabus" },

    highlights: [
      {
        title: "Build real apps with App Inventor",
        text: "A visual, block-based programming tool from MIT made for beginners. You focus on design and problem solving, not syntax, while learning to use sensors, manage data, and build clean interfaces."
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
      },
      {
        title: "A tinkering mindset",
        text: "Debugging, iteration, and code that does not work the first time are treated as part of learning, not setbacks."
      }
    ],

    stories: [
      {
        title: "Final showcase",
        term: "", // e.g. "Fall 2025"
        text: "Teams demonstrated their App Inventor projects to the class, walking classmates through live prototypes on phones and tablets. Projects included an app that makes the hidden energy use of AI visible, MISSED, a verified information hub for international students in the TML program, Eatropolis, a food app paired with its own podcast, and printed zines designed alongside app mockups.",
        photos: [
          {
            src: "assets/img/courses/mstu-4037/showcase-1.jpg",
            alt: "Four students gather around a laptop in front of a projected website about making AI's hidden energy use visible",
            caption: "Walking through an app that makes AI's hidden energy use visible"
          },
          {
            src: "assets/img/courses/mstu-4037/showcase-4.jpg",
            alt: "A student demonstrates the MISSED app on a tablet while classmates watch, with the project website projected behind them",
            caption: "Demonstrating MISSED, a verified information hub for international students"
          },
          {
            src: "assets/img/courses/mstu-4037/showcase-3.jpg",
            alt: "A tablet on a stand shows the MISSED sign-in screen",
            caption: "The MISSED sign-in screen, ready for a demo"
          },
          {
            src: "assets/img/courses/mstu-4037/showcase-5.jpg",
            alt: "Two students hold up laptops showing the Eatropolis app and its podcast cover",
            caption: "Eatropolis, a food app paired with a podcast"
          },
          {
            src: "assets/img/courses/mstu-4037/showcase-2.jpg",
            alt: "Close-up of hands holding a phone running a prototype app while another student points at the screen",
            caption: "Testing a prototype on a classmate's phone"
          },
          {
            src: "assets/img/courses/mstu-4037/showcase-6.jpg",
            alt: "Students look over printed zines and posters laid out on a table next to a laptop and phone",
            caption: "Printed zines and app mockups side by side"
          }
        ]
      }
    ]
  },

  "MSTU 4083-002": {
    instructorName: "Jooeun Shim"
  },

  "MSTU 4133-001": {
    instructorName: "Jooeun Shim"
  }

};
