import React from "react";
import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {cleanup, fireEvent, render, screen} from "@testing-library/react";
import {WidgetContainer, type WidgetDisplayListProps} from "@/components/WidgetContainer";
import {getav, setav} from "@/util/helper";

const mocks = vi.hoisted(() => ({
    editing: false,
    itemList: vi.fn(),
    getPanelData: vi.fn(),
    getOptionValues: vi.fn(),
    withTransaction: vi.fn(),
    showDialog: vi.fn(),
    useDialogContext: vi.fn(),
    moveItem: vi.fn()
}));

vi.mock("@/components/ItemList.tsx", () => ({
    default: (props: WidgetDisplayListProps) => {
        mocks.itemList(props);
        return <div data-testid="item-list" className={props.className} onClick={props.onClick}/>;
    }
}));

vi.mock("@/hoc/Dynamic.tsx", () => ({
    useStoreState: () => [mocks.editing]
}));

vi.mock("@/util/layouthandler.ts", () => ({
    default: {
        getPanelData: mocks.getPanelData,
        getOptionValues: mocks.getOptionValues,
        withTransaction: mocks.withTransaction
    }
}));

vi.mock("@/components/OverlayDialog.tsx", () => ({
    showDialog: mocks.showDialog
}));

vi.mock("@/components/exports.ts", () => ({
    useDialogContext: mocks.useDialogContext
}));

vi.mock("@/components/WidgetFactory.tsx", () => ({
    default: {createWidget: vi.fn()}
}));

vi.mock("@/components/EditWidgetDialog.jsx", () => ({
    EditWidgetDialogWithFunc: () => null
}));

const page = {location: "test-page"};
const widget = {name: "COG", weigth: 2};
const secondWidget = {name: "SOG", weigth: 1};
const panel = {list: [widget, secondWidget]};
const dialogContext = {id: "test-dialog-context"};

const getListProps = () => mocks.itemList.mock.calls[mocks.itemList.mock.calls.length - 1]?.[0] as WidgetDisplayListProps;

describe("WidgetContainer", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.editing = false;
        mocks.getPanelData.mockReturnValue(panel);
        mocks.getOptionValues.mockReturnValue({});
        mocks.useDialogContext.mockReturnValue(dialogContext);
        mocks.withTransaction.mockImplementation((_page, operation) => operation({moveItem: mocks.moveItem}));
    });

    afterEach(() => cleanup());

    test("renders panel mode and applies normalized widget weights", () => {
        render(<WidgetContainer page={page} panelName="main" mode="gps" useWeight/>);

        expect(screen.getByTestId("item-list")).toHaveClass("gps", "main");
        expect(mocks.getPanelData).toHaveBeenCalledWith(page, "main", {});
        expect(getListProps().itemList).toEqual([
            {widget, key: "COG", weightPercent: 200 / 3, mode: "gps"},
            {widget: secondWidget, key: "SOG", weightPercent: 100 / 3, mode: "gps"}
        ]);
    });

    test("forwards the widget details to the item click handler outside edit mode", () => {
        const onItemClick = vi.fn();
        render(<WidgetContainer page={page} panelName="main" onItemClick={onItemClick}/>);

        const event = setav({}, {item: {widget, index: 0}});
        getListProps().onItemClick?.(event);

        expect(onItemClick).toHaveBeenCalledOnce();
        expect(getav(onItemClick.mock.calls[0][0]).item).toEqual(widget);
    });

    test("opens the selected widget editor and forwards sort operations while editing", () => {
        mocks.editing = true;
        render(<WidgetContainer page={page} panelName="main" useWeight/>);

        const props = getListProps();
        expect(props.dragdrop).toBe(true);
        expect(props.dragFrame).toBe("main");
        expect(props.itemList[0].mode).toBe("horizontal");
        const event = setav({}, {item: {widget, index: 1}});
        props.onItemClick?.(event);

        expect(mocks.showDialog).toHaveBeenCalledOnce();
        expect(mocks.showDialog.mock.calls[0][0]).toBe(dialogContext);
        const editDialog = mocks.showDialog.mock.calls[0][1]();
        expect(editDialog.props).toMatchObject({
            index: 1,
            widgetItem: widget,
            pageWithOptions: page,
            panelname: "main",
            opt_options: {beginning: false, weight: true, types: ["!map"]}
        });

        props.onSortEnd?.(1, 0, "main", "other");

        expect(mocks.withTransaction).toHaveBeenCalledOnce();
        expect(mocks.withTransaction.mock.calls[0][0]).toBe(page);
        expect(mocks.moveItem).toHaveBeenCalledWith(page, "main", 1, 0, "other");
    });

    test("opens the add-widget dialog when the empty panel is clicked in edit mode", () => {
        mocks.editing = true;
        mocks.getPanelData.mockReturnValue(undefined);
        render(<WidgetContainer page={page} panelName="empty" useWeight/>);

        expect(screen.getByTestId("item-list")).toHaveClass("disabled");
        fireEvent.click(screen.getByTestId("item-list"));

        expect(mocks.showDialog).toHaveBeenCalledOnce();
        const editDialog = mocks.showDialog.mock.calls[0][1]();
        expect(editDialog.props).toMatchObject({
            pageWithOptions: page,
            panelname: "empty",
            widgetItem: undefined,
            opt_options: {beginning: false, weight: true, types: ["!map"]}
        });
    });
});
