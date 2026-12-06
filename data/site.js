// Site settings. To add a new semester:
//   1. Run tools/excel_to_catalog.py to create data/<id>/catalog.js
//   2. Copy data/2026-fall/details.js into data/<id>/details.js and fill it in over time
//   3. Add one line to the semesters list below (oldest first) and point defaultSemester
//      at the semester that should open when someone visits the site.
window.MSTU = {
  site: {
    title: "MSTU Courses",
    program: "Technology, Media and Learning (TML)",
    school: "Teachers College, Columbia University",
    lastUpdated: "December 2026",
    // Program website: the program name in the sidebar links here
    programUrl: "https://www.tc.columbia.edu/mathematics-science-and-technology/technology-media-and-learning/",
    // Links shown at the bottom of the sidebar
    links: [
      { label: "TML program website", url: "https://www.tc.columbia.edu/mathematics-science-and-technology/technology-media-and-learning/" },
      { label: "TC course catalog", url: "https://www.tc.columbia.edu/academics/courses/" }
    ],
    // dates: shown on every course page of that semester unless the course sets its own
    semesters: [
      { id: "2026-fall", label: "Fall 2026", dates: "Sep 2 to Dec 22, 2026" },
      { id: "2026-winter", label: "Winter 2026", dates: "" },
      { id: "2027-spring", label: "Spring 2027", dates: "Jan 19 to May 10, 2027" }
      // { id: "2027-fall", label: "Fall 2027", dates: "" },
    ],
    defaultSemester: "2027-spring"
  },
  catalogs: {},
  details: {}
};
