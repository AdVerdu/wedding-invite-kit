import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";
import ErrorScreen from "./ErrorScreen";

describe("ErrorScreen", () => {
  it("shows a generic message without retry", () => {
    render(() => <ErrorScreen message="Este enlace no es válido" />);

    expect(screen.getByRole("heading", { name: "Este enlace no es válido" })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows retry for recoverable errors", () => {
    const onRetry = vi.fn();

    render(() => (
      <ErrorScreen
        message="La invitación no está disponible"
        retry="Reintentar"
        onRetry={onRetry}
      />
    ));

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
