import ProxyCreateActionConfigPublishCms from "@/components/user/proxy/proxy/create-action/config/ProxyCreateActionConfigPublishCms";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

it.each([null, 123])(
  "cancels or saves a CMS action with end time %s",
  async (endTime) => {
    const user = userEvent.setup();
    const onSubmit = jest.fn();
    const onCancel = jest.fn();
    render(
      <ProxyCreateActionConfigPublishCms
        endTime={endTime}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      action_type: ApiProfileProxyActionType.PublishCms,
      end_time: endTime,
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  }
);
