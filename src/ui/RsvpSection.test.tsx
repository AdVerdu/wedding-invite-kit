import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RsvpSection as RsvpSectionData } from "../content/types";
import { RSVP_NAMES_STORAGE_KEY } from "../rsvp/session";
import RsvpSection from "./RsvpSection";

const mocks = vi.hoisted(() => ({
  ensureTallyScript: vi.fn(async () => true),
  loadTallyEmbeds: vi.fn(() => true),
}));

vi.mock("../rsvp/script", () => ({
  ensureTallyScript: mocks.ensureTallyScript,
  loadTallyEmbeds: mocks.loadTallyEmbeds,
}));

const configured: RsvpSectionData = {
  id: "rsvp",
  type: "rsvp",
  title: "Confirma tu asistencia",
  tallyUrl: "https://tally.so/embed/abc123",
  nameFieldId: "field_name",
};

const withAttendance: RsvpSectionData = {
  ...configured,
  attendance: {
    fieldId: "field_attendance",
    acceptedValues: ["Yes, with pleasure!"],
    declinedValues: ["Regretfully decline"],
  },
  messages: {
    accepted: "Nos alegra mucho, {name}. 🥂",
    declined: "Te echaremos de menos, {name}. 🤍",
    generic: "Gracias por responder. ✨",
  },
};

const unavailable: RsvpSectionData = {
  id: "rsvp",
  type: "rsvp",
  title: "RSVP",
};

const attendance = (choice: string) => ({
  id: "field_attendance",
  answer: { value: choice },
});

const submission = (name: string, formId = "abc123", fields: unknown[] = []) => ({
  event: "Tally.FormSubmitted",
  payload: {
    formId,
    fields: [{ id: "field_name", answer: { value: name } }, ...fields],
  },
});

const send = (data: unknown, origin = "https://tally.so"): void => {
  window.dispatchEvent(new MessageEvent("message", { origin, data: JSON.stringify(data) }));
};

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", undefined);
  mocks.ensureTallyScript.mockReset().mockResolvedValue(true);
  mocks.loadTallyEmbeds.mockReset().mockReturnValue(true);
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("RsvpSection embed", () => {
  it("renders one localized iframe for a configured language", async () => {
    render(() => <RsvpSection section={configured} language="es" />);

    const iframe = await screen.findByTitle("Formulario de confirmación de asistencia");
    expect(iframe.getAttribute("data-tally-src")).toBe("https://tally.so/embed/abc123");
    expect(iframe.getAttribute("loading")).toBe("lazy");
    expect(iframe.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    await waitFor(() => expect(mocks.ensureTallyScript).toHaveBeenCalledTimes(1));
  });

  it("does not load Tally for a language without a form", () => {
    render(() => <RsvpSection section={unavailable} language="en" />);

    expect(screen.getByRole("status").textContent).toBe("The Tally form is not available for en.");
    expect(screen.queryByTitle("RSVP form")).toBeNull();
    expect(mocks.ensureTallyScript).not.toHaveBeenCalled();
  });

  it("waits until the RSVP slot is near the viewport", async () => {
    let callback: IntersectionObserverCallback | undefined;
    class MockIntersectionObserver {
      constructor(next: IntersectionObserverCallback) {
        callback = next;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal(
      "IntersectionObserver",
      MockIntersectionObserver as unknown as typeof IntersectionObserver,
    );

    render(() => <RsvpSection section={configured} language="en" />);

    expect(mocks.ensureTallyScript).not.toHaveBeenCalled();
    callback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
    await waitFor(() => expect(mocks.ensureTallyScript).toHaveBeenCalledTimes(1));
  });

  it("shows a safe fallback link when the script fails", async () => {
    mocks.ensureTallyScript.mockResolvedValue(false);

    render(() => <RsvpSection section={configured} language="es" />);

    const link = await screen.findByRole("link", { name: "Abrir el formulario en Tally" });
    expect(link.getAttribute("href")).toBe("https://tally.so/embed/abc123");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(screen.queryByTitle("Formulario de confirmación de asistencia")).toBeNull();
  });
});

describe("RsvpSection submissions", () => {
  it("appends a valid name, unmounts the form, and shows the list", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("  Alex  "));

    expect(await screen.findByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂")).toBeTruthy();
    expect(screen.queryByTitle("Formulario de confirmación de asistencia")).toBeNull();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBe(JSON.stringify(["Alex"]));
  });

  it("shows the happy line as a transient toast and keeps only the list at rest", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("Alex"));

    const toast = await screen.findByRole("status");
    expect(toast.textContent).toBe("¡Qué alegría, Alex! Nos vemos en la boda. 🥂");
    expect(toast.getAttribute("data-toast")).toBe("true");
    const listTitle = screen.getByText("Nombres confirmados en esta sesión");
    expect(listTitle.closest("div")?.textContent).not.toContain("¡Qué alegría");
  });

  it("does not show a toast for a restored confirmation", () => {
    sessionStorage.setItem(RSVP_NAMES_STORAGE_KEY, JSON.stringify(["Alex"]));

    render(() => <RsvpSection section={configured} language="es" />);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂")).toBeNull();
    expect(screen.getByText("Alex")).toBeTruthy();
  });

  it("ignores wrong origin and wrong form events", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("Alex"), "https://example.com");
    send(submission("Alex", "otherForm"));

    expect(screen.getByTitle("Formulario de confirmación de asistencia")).toBeTruthy();
    expect(screen.queryByText("Alex")).toBeNull();
  });

  it("shows a generic confirmation without appending when the name is unavailable", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send({ event: "Tally.FormSubmitted", payload: { formId: "abc123", fields: [] } });

    expect(await screen.findByText("¡Qué alegría! Nos vemos en la boda. 🥂")).toBeTruthy();
    expect(screen.queryByText("Nombres confirmados en esta sesión")).toBeNull();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBeNull();
  });

  it("adds only accepted attendance choices and uses the configured accepted message", async () => {
    render(() => <RsvpSection section={withAttendance} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("Alex", "abc123", [attendance("Yes, with pleasure!")]));

    expect(await screen.findByText("Nos alegra mucho, Alex. 🥂")).toBeTruthy();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBe(JSON.stringify(["Alex"]));
  });

  it("shows the declined message without adding the name", async () => {
    render(() => <RsvpSection section={withAttendance} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("Sam", "abc123", [attendance("Regretfully decline")]));

    expect(await screen.findByText("Te echaremos de menos, Sam. 🤍")).toBeTruthy();
    expect(screen.queryByText("Nombres confirmados en esta sesión")).toBeNull();
    expect(screen.queryByText("Sam")).toBeNull();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBeNull();
  });

  it("uses the generic message for an unknown attendance choice", async () => {
    render(() => <RsvpSection section={withAttendance} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");

    send(submission("Alex", "abc123", [attendance("Maybe")]));

    expect(await screen.findByText("Gracias por responder. ✨")).toBeTruthy();
    expect(screen.queryByText("Nombres confirmados en esta sesión")).toBeNull();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBeNull();
  });

  it("keeps the confirmation and list while adding another person", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");
    send(submission("Alex"));
    await screen.findByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂");

    fireEvent.click(screen.getByRole("button", { name: "Añadir otra persona" }));

    expect(await screen.findByTitle("Formulario de confirmación de asistencia")).toBeTruthy();
    expect(screen.queryByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂")).toBeNull();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(document.querySelectorAll("iframe")).toHaveLength(1);

    send(submission("Sam"));
    expect(await screen.findByText("¡Qué alegría, Sam! Nos vemos en la boda. 🥂")).toBeTruthy();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(screen.getByText("Sam")).toBeTruthy();
    expect(screen.queryByTitle("Formulario de confirmación de asistencia")).toBeNull();
    expect(sessionStorage.getItem(RSVP_NAMES_STORAGE_KEY)).toBe(JSON.stringify(["Alex", "Sam"]));
  });

  it("restores the last confirmation and list from the same session", async () => {
    sessionStorage.setItem(RSVP_NAMES_STORAGE_KEY, JSON.stringify(["Alex", "Sam"]));

    render(() => <RsvpSection section={configured} language="es" />);

    expect(screen.queryByText("¡Qué alegría, Sam! Nos vemos en la boda. 🥂")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Alex")).toBeTruthy();
    expect(screen.getByText("Sam")).toBeTruthy();
    expect(screen.queryByTitle("Formulario de confirmación de asistencia")).toBeNull();
    expect(screen.getByRole("button", { name: "Añadir otra persona" })).toBeTruthy();
    expect(mocks.ensureTallyScript).not.toHaveBeenCalled();
  });

  it("allows duplicate names", async () => {
    render(() => <RsvpSection section={configured} language="es" />);
    await screen.findByTitle("Formulario de confirmación de asistencia");
    send(submission("Alex"));
    await screen.findByText("¡Qué alegría, Alex! Nos vemos en la boda. 🥂");
    fireEvent.click(screen.getByRole("button", { name: "Añadir otra persona" }));
    await screen.findByTitle("Formulario de confirmación de asistencia");
    send(submission("Alex"));

    expect(await screen.findByText("Nombres confirmados en esta sesión")).toBeTruthy();
    expect(screen.getAllByText("Alex")).toHaveLength(2);
  });
});
