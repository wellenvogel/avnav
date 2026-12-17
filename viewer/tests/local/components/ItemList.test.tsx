import React from "react";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {afterEach, describe, expect, test, vi} from "vitest";
import ItemList, {ItemListEntry, ProcessedItemListEntry} from "@/components/ItemList";
import {getav} from "@/util/helper";

interface TestItemData {
    id: number;
    label: string;
    kind?: "visible" | "hidden";
}

type TestItem = ItemListEntry<TestItemData>;
type TestItemProps = ProcessedItemListEntry<TestItemData>;

const TestItemComponent = ({id, label, index, selected, className, onClick}: TestItemProps) => (
    <button className={className} data-index={index} data-id={id} data-selected={selected} onClick={onClick}>
        {label}
    </button>
);

describe("ItemList", () => {
    afterEach(() => cleanup());

    test("renders typed item fields through itemClass", () => {
        const items: TestItem[] = [
            {id: 7, name: "seven", label: "Item seven"},
            {id: 8, name: "eight", label: "Item eight"}
        ];

        render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent}/>);

        expect(screen.getByText("Item seven")).toHaveAttribute("data-id", "7");
        expect(screen.getByText("Item eight")).toHaveAttribute("data-index", "1");
    });

    test("marks the item at selectedIndex", () => {
        const items: TestItem[] = [
            {id: 7, name: "seven", label: "Item seven"},
            {id: 8, name: "eight", label: "Item eight"}
        ];

        render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent} selectedIndex={1}/>);
        expect(screen.getByText("Item eight")).toHaveClass("focusSelect");
        expect(screen.getByText("Item seven")).not.toHaveClass("focusSelect");
    });

    test("marks the item matching selectedKey", () => {
        const items: TestItem[] = [
            {id: 7, name: "seven", label: "Item seven"},
            {id: 8, name: "eight", label: "Item eight"}
        ];

        render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent} selectedKey="seven"/>);
        expect(screen.getByText("Item seven")).toHaveClass("focusSelect");
        expect(screen.getByText("Item eight")).not.toHaveClass("focusSelect");
    });

    test("lets itemCreator choose a component or omit an item", () => {
        const items: TestItem[] = [
            {id: 7, name: "seven", label: "Visible item", kind: "visible"},
            {id: 8, name: "eight", label: "Hidden item", kind: "hidden"}
        ];
        const creator = vi.fn((item: TestItem) => item.kind === "hidden" ? null : TestItemComponent);

        render(<ItemList<TestItemData> itemList={items} itemCreator={creator}/>);

        expect(screen.getByText("Visible item")).toBeInTheDocument();
        expect(screen.queryByText("Hidden item")).not.toBeInTheDocument();
        expect(creator).toHaveBeenCalledTimes(2);
    });

    test("adds the clicked item to the AvNav event data", () => {
        const items: TestItem[] = [{id: 7, name: "seven", label: "Item seven"}];
        const onItemClick = vi.fn();

        render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent} onItemClick={onItemClick}/>);
        fireEvent.click(screen.getByRole("button", {name: "Item seven"}));

        expect(onItemClick).toHaveBeenCalledOnce();
        const event = onItemClick.mock.calls[0][0];
        expect(getav(event).item).toMatchObject({id: 7, name: "seven", label: "Item seven", index: 0});
    });

    test("reverses the displayed index", () => {
        const items: TestItem[] = [
            {id: 7, name: "seven", label: "Item seven"},
            {id: 8, name: "eight", label: "Item eight"}
        ];
        const {container} = render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent} reverse/>);

        expect(container.querySelector('[data-id="7"]')).toHaveAttribute("data-index", "2");
        expect(container.querySelector('[data-id="8"]')).toHaveAttribute("data-index", "1");
    });

    test("hides an empty list when requested", () => {
        const {container} = render(<ItemList<TestItemData> itemList={[]} itemClass={TestItemComponent} hideOnEmpty/>);
        expect(container.firstChild).toBeNull();
    });

    test("passes typed entries to keyFunction", () => {
        const items: TestItem[] = [{id: 7, name: "seven", label: "Item seven"}];
        const keyFunction = vi.fn((item: TestItem) => `entry-${item.id}`);

        render(<ItemList<TestItemData> itemList={items} itemClass={TestItemComponent} keyFunction={keyFunction}/>);

        expect(keyFunction).toHaveBeenCalledWith(items[0]);
    });
});



