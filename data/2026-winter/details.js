// Course pages for Winter 2026.
//
// Each entry is keyed by "<Course Code>-<first section>", for example "MSTU 5199-W1".
// Every field is optional. Leave a field out (or empty) and that part of the page is hidden.
// See data/2027-spring/details.js for a filled-in example (MSTU 4088).
//
//   instructorName : full name to show instead of the short name from the Excel file
//   instructorUrl  : link to the instructor's profile page
//   dates          : class meeting dates
//   tagline        : one line shown under the course title
//   cover          : image shown at the top of the course page
//   syllabus       : { url, label }   link to a syllabus. For a PDF, upload it to assets/files/
//                    and use a relative path, e.g. { url: "assets/files/mstu-5199-syllabus.pdf" }
//   flyer          : { image, pdf }   flyer image shown on the page, optional PDF download
//   highlights     : [ { title, text } ]   up to 5 are shown
//   stories        : [ { title, term, text, photos: [ { src, alt, caption } ] } ]
//
// Photos go in assets/img/courses/<course-code>/ and are referenced by relative path.

window.MSTU.details["2026-winter"] = {

  // "MSTU 5199-W1": {
  //   instructorName: "Paulo Blikstein",
  //   tagline: "",
  //   syllabus: { url: "assets/files/mstu-5199-syllabus.pdf", label: "View syllabus" },
  //   highlights: [
  //     { title: "", text: "" }
  //   ],
  //   stories: [
  //     { title: "", term: "Winter 2026", text: "", photos: [ { src: "assets/img/courses/mstu-5199/photo-1.jpg", alt: "", caption: "" } ] }
  //   ]
  // }

};
