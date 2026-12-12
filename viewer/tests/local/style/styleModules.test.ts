import {describe, expect, test} from "vitest";
import icons from "@/style/icons.module.less";
import buttons from "@/style/button_text.module.less";

describe("viewer LESS modules", () => {
    test("exports the original icon and button class names", () => {
        expect(icons.Empty).toBe("Empty");
        expect(buttons.Cancel).toBe("Cancel");
        expect(icons.notAClass).toBeUndefined();
    });
});
