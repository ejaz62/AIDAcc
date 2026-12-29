/**
 * The approved class schedule (December 2026): the one place the website's own pages take it from.
 * The same facts are in knowledge/aida/04-duration-and-schedule.md; tests keep the two in step.
 * Online and Lahore classes have different days, so always name which one is meant.
 * Not decided, so never state them: batch start dates, Lahore class times, the classroom address.
 */
export const CLASS_SCHEDULE = {
  online: {
    title: "Online classes on Zoom",
    rows: [
      ["First week", "Monday to Friday"],
      ["From the second week", "Monday to Wednesday"],
      ["Class time", "9:00 pm to 10:00 pm Pakistan time (PKT), extended when required"],
      ["Thursday to Sunday", "After the first week, these are preparation and practice days: review lessons, practise, and complete exercises and assignments"],
    ],
  },
  lahore: {
    title: "Physical classes in Lahore",
    rows: [
      ["Group A", "Monday, Tuesday and Wednesday"],
      ["Group B", "Thursday, Friday and Saturday"],
      ["Class length", "About one hour or slightly longer. Both groups cover the same programme content"],
      ["Class time", "Arranged to suit students, so not fixed yet. Possible afternoon, evening and late-evening slots include 2:00–3:00 pm and 3:30–4:30 pm. These are examples, not confirmed times"],
    ],
  },
} as const;

/** One-sentence versions for answers and introductions. */
export const ONLINE_CLASSES =
  "Online classes on Zoom run Monday to Friday in the first week, then Monday to Wednesday from the second week, 9:00 pm to 10:00 pm Pakistan time (PKT), extended when required. Thursday to Sunday are then for preparation and practice.";
export const LAHORE_CLASSES =
  "Physical classes in Lahore have two groups: Group A on Monday, Tuesday and Wednesday, or Group B on Thursday, Friday and Saturday. Each class is about one hour or slightly longer, and the time is arranged to suit students.";
