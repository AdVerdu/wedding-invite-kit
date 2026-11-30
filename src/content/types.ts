export type SupportedLanguage = "es" | "en";

export type ListItem = {
  label: string;
  value?: string;
  href?: string;
};

export type LinkItem = {
  label: string;
  href: string;
};

export type FaqItem = {
  question: string;
  answer: string;
};

export type TextBlock = {
  type: "text";
  text: string;
};

export type ParagraphsBlock = {
  type: "paragraphs";
  paragraphs: string[];
};

export type ListBlock = {
  type: "list";
  items: ListItem[];
};

export type LinksBlock = {
  type: "links";
  items: LinkItem[];
};

export type FaqBlock = {
  type: "faq";
  items: FaqItem[];
};

export type ContentBlock = TextBlock | ParagraphsBlock | ListBlock | LinksBlock | FaqBlock;

export type ContentSection = {
  id: string;
  title?: string;
  blocks: ContentBlock[];
};

export type RsvpAttendance = {
  fieldId: string;
  acceptedValues: string[];
  declinedValues: string[];
};

export type RsvpMessages = {
  accepted?: string;
  declined?: string;
  generic?: string;
};

export type RsvpSection = {
  id: string;
  type: "rsvp";
  title?: string;
  tallyUrl?: string;
  nameFieldId?: string;
  attendance?: RsvpAttendance;
  messages?: RsvpMessages;
};

export type ConfiguredRsvpSection = RsvpSection & {
  tallyUrl: string;
  nameFieldId: string;
};

export type Section = ContentSection | RsvpSection;

export type CountdownLabels = {
  days: string;
  hours: string;
  minutes: string;
};

export type CountdownContent = {
  labels: CountdownLabels;
  completed: string;
};

export type Content = {
  version: 1;
  sectionNumbers?: boolean;
  couple: {
    names: [string, string];
  };
  event: {
    date: string;
    countdown?: CountdownContent;
  };
  sections: Section[];
};
