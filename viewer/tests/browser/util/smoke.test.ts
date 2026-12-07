import {describe, expect, it} from "vitest";

describe("browser test setup", () => {
    it("runs in a browser context", () => {
        const element = document.createElement("div");
        element.textContent = "ok";
        document.body.appendChild(element);
        expect(document.body.textContent).toContain("ok");
    });
});
