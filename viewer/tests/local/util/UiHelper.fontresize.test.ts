import {afterEach, describe, expect, test, vi} from "vitest";
import {resizeByQuerySelector, resizeElementFont} from "@/util/UiHelper";

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe("font resizing", () => {
    test("starts at 250 percent when the element fits", () => {
        const element=document.createElement("div");
        resizeElementFont(element);
        expect(element.style.fontSize).toBe("250%");
    });

    test("shrinks until both dimensions fit", () => {
        const element=document.createElement("div");
        vi.spyOn(element,"scrollHeight","get").mockReturnValue(100);
        vi.spyOn(element,"clientHeight","get").mockReturnValue(100);
        vi.spyOn(element,"scrollWidth","get").mockReturnValueOnce(200).mockReturnValue(100);
        vi.spyOn(element,"clientWidth","get").mockReturnValue(100);

        resizeElementFont(element);

        expect(parseFloat(element.style.fontSize)).toBeCloseTo(250/1.5);
    });

    test("clamps the font size to 10 percent when content cannot fit", () => {
        const element=document.createElement("div");
        vi.spyOn(element,"scrollHeight","get").mockReturnValue(200);
        vi.spyOn(element,"clientHeight","get").mockReturnValue(100);

        resizeElementFont(element);

        expect(element.style.fontSize).toBe("10%");
    });

    test("resizes only elements matching the selector", () => {
        const first=document.createElement("div");
        const second=document.createElement("div");
        const other=document.createElement("div");
        first.className="resize";
        second.className="resize";
        document.body.append(first,second,other);

        resizeByQuerySelector(".resize");

        expect(first.style.fontSize).toBe("250%");
        expect(second.style.fontSize).toBe("250%");
        expect(other.style.fontSize).toBe("");
    });
});
