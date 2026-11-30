import type { ConfiguredRsvpSection, Content, ContentSection, RsvpSection, Section } from "./types";

export function isRsvpSection(section: Section): section is RsvpSection {
  return "type" in section && section.type === "rsvp";
}

export function isContentSection(section: Section): section is ContentSection {
  return !isRsvpSection(section);
}

export function isConfiguredRsvpSection(section: RsvpSection): section is ConfiguredRsvpSection {
  return (
    typeof section.tallyUrl === "string" &&
    section.tallyUrl.length > 0 &&
    typeof section.nameFieldId === "string" &&
    section.nameFieldId.length > 0
  );
}

export function findRsvpSection(content: Content): RsvpSection | undefined {
  return content.sections.find(isRsvpSection);
}
