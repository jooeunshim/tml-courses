// Site settings. To add a new semester:
//   1. Run tools/excel_to_catalog.py to create data/<id>/catalog.js
//   2. (Optional) Copy data/2027-spring/details.js into data/<id>/details.js
//   3. Add one line to the semesters list below. The first entry is shown by default.
window.MSTU = {
  site: {
    title: "MSTU Courses",
    program: "Communication, Media, and Learning Technologies Design (TML)",
    school: "Teachers College, Columbia University",
    lastUpdated: "November 2026",
    // Optional: link shown at the bottom of the sidebar (e.g. the program website)
    programUrl: "",
    semesters: [
      { id: "2027-spring", label: "Spring 2027" }
      // { id: "2027-fall", label: "Fall 2027" },
    ]
  },
  catalogs: {},
  details: {}
};
