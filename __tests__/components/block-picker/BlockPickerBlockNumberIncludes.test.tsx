import { render, screen, fireEvent } from '@testing-library/react';
import BlockPickerBlockNumberIncludes from '@/components/block-picker/BlockPickerBlockNumberIncludes';

describe('BlockPickerBlockNumberIncludes', () => {
  it('renders with provided value', () => {
    render(
      <BlockPickerBlockNumberIncludes disabled={false} blockNumberIncludes="42" setBlockNumberIncludes={jest.fn()} />
    );
    const input = screen.getByPlaceholderText('For example, 42, 69, 42069, 6529');
    expect(input).toHaveAccessibleName('Block number includes');
    expect(input).toHaveValue('42');
  });

  it('calls setBlockNumberIncludes on change', () => {
    const setValue = jest.fn();
    render(
      <BlockPickerBlockNumberIncludes disabled={false} blockNumberIncludes="" setBlockNumberIncludes={setValue} />
    );
    const input = screen.getByRole('textbox', { name: 'Block number includes' });
    fireEvent.change(input, { target: { value: '69' } });
    expect(setValue).toHaveBeenCalledWith('69');
  });
});
