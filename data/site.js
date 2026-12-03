// Site settings. To add a new semester:
//   1. Run tools/excel_to_catalog.py to create data/<id>/catalog.js
//   2. Copy data/2026-fall/details.js into data/<id>/details.js and fill it in over time
//   3. Add one line to the semesters list below (oldest first) and point defaultSemester
//      at the semester that should open when someone visits the site.
window.MSTU = {
  site: {
    title: "MSTU Courses",
    program: "Communication, Media, and Learning Technologies Design (TML)",
    school: "Teachers College, Columbia University",
    lastUpdated: "December 2026",
    // Optional: link shown at the bottom of the sidebar (e.g. the program website)
    programUrl: "",
    semesters: [
      { id: "2026-fall", label: "Fall 2026" },
      { id: "2026-winter", label: "Winter 2026" },
      { id: "2027-spring", label: "Spring 2027" }
      // { id: "2027-fall", label: "Fall 2027" },
    ],
    defaultSemester: "2027-spring"
  },
  catalogs: {},
  details: {}
};
