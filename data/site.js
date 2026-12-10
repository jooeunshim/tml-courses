// Site settings.
//
// Course content comes from the "TML Course Site Data" Google Sheet when dataUrl is set
// (the Apps Script web app URL, see tools/apps-script/). Semesters, courses, pages, photos and
// syllabi are then all managed in the sheet, and the lists below are only a fallback.
// If dataUrl is empty or the sheet cannot be reached, the site uses the files in data/<semester>/.
window.MSTU = {
  site: {
    dataUrl: "https://script.google.com/macros/s/AKfycbxB1cgo7cBB0JEUF5DDDgGAgVIDWlbCjXGDD4SX7BwzoZb4vprY65vXrwmuO87YYgud/exec",
    photoMaxAgeYears: 3,
    title: "MSTU Courses",
    program: "Technology, Media and Learning (TML)",
    school: "Teachers College, Columbia University",
    lastUpdated: "December 2026",
    // Program website: the program name in the sidebar links here
    programUrl: "https://www.tc.columbia.edu/mathematics-science-and-technology/technology-media-and-learning/",
    // Links shown at the bottom of the sidebar
    links: [
      { label: "TML program website", url: "https://www.tc.columbia.edu/mathematics-science-and-technology/technology-media-and-learning/" },
      { label: "TML Instagram", url: "https://www.instagram.com/tc__tml/" },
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
