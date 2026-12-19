import { t } from '@/i18n/messages';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UserLevel from '@/components/user/utils/level/UserLevel';

describe('UserLevel', () => {
  it('keeps a translated level label visible and in the button name', () => {
    const languages = jest
      .spyOn(navigator, 'languages', 'get')
      .mockReturnValue(['ja-JP']);
    try {
      render(<UserLevel level={42} />);
      const name = t('ja-JP', 'waves.preview.level', { level: 42 });
      expect(name).not.toBe('Level 42');
      expect(screen.getByRole('button', { name })).toHaveTextContent(name);
    } finally {
      languages.mockRestore();
    }
  });

  it('applies color and size classes', () => {
    const { container } = render(<UserLevel level={50} size="sm" />);
    expect(container.firstChild).toHaveClass('tw-text-[#DAC660]');
    expect(container.firstChild).toHaveClass('tw-text-sm');
  });

  it('opens levels page in new tab when clicked', async () => {
    const open = jest.spyOn(window, 'open').mockImplementation();
    render(<UserLevel level={10} />);
    await userEvent.click(screen.getByRole('button'));
    expect(open).toHaveBeenCalledWith(
      `${window.location.origin}/network/levels`,
      '_blank',
      'noopener,noreferrer'
    );
    open.mockRestore();
  });
});
