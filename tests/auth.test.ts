import { describe, expect, it } from "vitest";
import {
  getRequestErrorStatus,
  isPublicSandboxViewer,
  RequestAuthError,
  roleCanAccess,
} from "../src/lib/db/server";

describe("role access", () => {
  it("allows all organisation roles to read", () => {
    expect(roleCanAccess("owner", "read")).toBe(true);
    expect(roleCanAccess("documentation", "read")).toBe(true);
    expect(roleCanAccess("viewer", "read")).toBe(true);
  });

  it("keeps viewers read-only and reserves approval for owners", () => {
    expect(roleCanAccess("viewer", "write")).toBe(false);
    expect(roleCanAccess("documentation", "write")).toBe(true);
    expect(roleCanAccess("documentation", "owner")).toBe(false);
    expect(roleCanAccess("owner", "owner")).toBe(true);
  });

  it("allows public sandbox login only for a viewer in the marked sandbox organisation", () => {
    expect(isPublicSandboxViewer({ role: "viewer" }, { is_public_sandbox: true })).toBe(true);
    expect(isPublicSandboxViewer({ role: "documentation" }, { is_public_sandbox: true })).toBe(false);
    expect(isPublicSandboxViewer({ role: "owner" }, { is_public_sandbox: true })).toBe(false);
    expect(isPublicSandboxViewer({ role: "viewer" }, { is_public_sandbox: false })).toBe(false);
    expect(isPublicSandboxViewer(null, { is_public_sandbox: true })).toBe(false);
  });

  it("distinguishes auth, input, and server failures", () => {
    expect(getRequestErrorStatus(new RequestAuthError("Sign in", 401))).toBe(401);
    expect(getRequestErrorStatus(new SyntaxError("Invalid JSON"))).toBe(400);
    expect(getRequestErrorStatus(new Error("Database unavailable"))).toBe(500);
  });
});
