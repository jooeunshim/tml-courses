// Course pages for Spring 2027.
//
// Each entry is keyed by "<Course Code>-<first section>", for example "MSTU 4088-002".
// Every field is optional. Leave a field out (or empty) and that part of the page is hidden.
//
//   instructorName : full name to show instead of the short name from the Excel file
//   instructorUrl  : link to the instructor's profile page
//   dates          : class meeting dates
//   tagline        : one line shown under the course title
//   cover          : image shown at the top of the course page
//   syllabus       : { url, label }   link to a syllabus. For a PDF, upload it to assets/files/
//                    and use a relative path, e.g. { url: "assets/files/mstu-4088-syllabus.pdf" }.
//                    A Google Doc or any other link works the same way. If the Excel catalog has
//                    a Syllabus column, that link is used when this field is left out.
//   flyer          : { image, pdf }   flyer image shown on the page, optional PDF download
//   highlights     : [ { title, text } ]   up to 5 are shown
//   stories        : [ { title, term, text, photos: [ { src, alt, caption } ] } ]
//
// Photos go in assets/img/courses/<course-code>/ and are referenced by relative path.

window.MSTU.details["2027-spring"] = {

  "MSTU 4088-002": {
    instructorName: "Jooeun Shim",
    instructorUrl: "",
    dates: "Jan 19 to May 10, 2027",
    tagline: "How do people learn? How can technology create experiences that make learning easier?",
    cover: "assets/img/courses/mstu-4088/poster-session-3.jpg",

    syllabus: {
      url: "https://docs.google.com/document/d/15AA1cgzM5kKWqnlDvfJFKwRoEq-H-GhZWLjohnKQBOg/edit?usp=sharing",
      label: "View syllabus"
    },

    // flyer: { image: "assets/img/courses/mstu-4088/flyer.png", pdf: "assets/files/mstu-4088-flyer.pdf" },
    flyer: null,

    highlights: [
      {
        title: "Foundations of the Learning Sciences",
        text: "Read and discuss theoretical and empirical research that shaped this interdisciplinary field."
      },
      {
        title: "Learning in context",
        text: "Study how people think, act, and learn in classrooms, offices, museums, homes, and playgrounds, not only in controlled lab settings."
      },
      {
        title: "Four strands of the field",
        text: "Dig into the cognitive, social, cultural, and design strands that make up the Learning Sciences."
      },
      {
        title: "Studying learning in the wild",
        text: "Examine key methodological considerations for researching learning where it actually happens."
      },
      {
        title: "Designing tools for learning",
        text: "Explore technological design techniques for building powerful learning environments and tools."
      }
    ],

    stories: [
      {
        title: "Poster session",
        term: "", // e.g. "Spring 2026"
        text: "Students shared their projects in a class poster session, presenting their posters and discussing each other's work in small groups. One team presented Code Nexus, a computer supported collaborative learning platform concept for computational thinking.",
        photos: [
          {
            src: "assets/img/courses/mstu-4088/poster-session-1.jpg",
            alt: "Two students hang a poster titled CSCL Technology on a whiteboard wall",
            caption: "Putting up the Code Nexus poster"
          },
          {
            src: "assets/img/courses/mstu-4088/poster-session-2.jpg",
            alt: "Students talk in a group in front of a screen listing poster groups",
            caption: "Groups gather before presentations begin"
          },
          {
            src: "assets/img/courses/mstu-4088/poster-session-3.jpg",
            alt: "A student points to her poster while classmates listen",
            caption: "Walking classmates through a project"
          }
        ]
      }
    ]
  }

};
