import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import CreateCustomSnapshotFormAddWalletsModal from '@/components/distribution-plan-tool/create-custom-snapshots/form/CreateCustomSnapshotFormAddWalletsModal';

jest.mock(
  '@/components/distribution-plan-tool/create-custom-snapshots/form/CreateCustomSnapshotFormUpload',
  () => ({ fileName, setFileName, setTokens }: any) => (
    <div data-testid="upload" onClick={() => setFileName('file.csv')} />
  )
);

const tableMock = jest.fn((props: any) => <div data-testid="table" />);
jest.mock(
  '@/components/distribution-plan-tool/create-custom-snapshots/form/CreateCustomSnapshotFormTable',
  () => ({
    __esModule: true,
    default: (props: any) => tableMock(props),
  })
);

describe('CreateCustomSnapshotFormAddWalletsModal', () => {
  const defaultProps = {
    fileName: null,
    setFileName: jest.fn(),
    tokens: [],
    addUploadedTokens: jest.fn(),
    chunkSize: 500,
    maxRows: 100000,
    setManualWallet: jest.fn(),
    addManualWallet: jest.fn(),
    onRemoveToken: jest.fn(),
  };

  it('updates manual wallet and adds it', () => {
    render(<CreateCustomSnapshotFormAddWalletsModal {...defaultProps} />);
    const input = screen.getByRole('textbox', { name: 'Wallet address' });
    fireEvent.change(input, { target: { value: '0xabc' } });
    expect(defaultProps.setManualWallet).toHaveBeenCalledWith('0xabc');
    const addButton = screen.getByRole('button', { name: 'Add' });
    fireEvent.click(addButton);
    expect(defaultProps.addManualWallet).toHaveBeenCalled();
  });


  it('announces an exceeded batch limit and rounds up the snapshot count', () => {
    const tokens = Array.from({ length: 1001 }, (_, index) => ({
      owner: String(index),
    }));
    const { rerender } = render(
      <CreateCustomSnapshotFormAddWalletsModal
        {...defaultProps}
        maxRows={1000}
        tokens={tokens.slice(0, 1)}
      />
    );
    expect(screen.getByRole('heading', { name: 'Add wallets' })).toBeInTheDocument();
    expect(screen.getByText('Wallets added: 1. Custom snapshots to create: 1.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    rerender(
      <CreateCustomSnapshotFormAddWalletsModal
        {...defaultProps}
        maxRows={1000}
        tokens={tokens}
      />
    );
    expect(screen.getByText('Wallets added: 1,001. Custom snapshots to create: 3.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Maximum wallets per batch: 1,000.');
  });

  it('uses the browser locale for the wallet field and batch limit', () => {
    const languages = jest.spyOn(globalThis.navigator, 'languages', 'get');
    try {
      languages.mockReturnValue(['fr-FR']);
      render(<CreateCustomSnapshotFormAddWalletsModal {...defaultProps} />);
      expect(screen.getByRole('textbox', { name: 'Adresse du portefeuille' })).toBeInTheDocument();
      expect(screen.getByText('Vous pouvez ajouter jusqu’à 100 000 portefeuilles par lot.')).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it('passes tokens to the table', () => {
    const props = { ...defaultProps, tokens: [{ owner: '0x1' } as any] };
    render(<CreateCustomSnapshotFormAddWalletsModal {...props} />);
    expect(tableMock).toHaveBeenCalledWith(
      expect.objectContaining({ tokens: props.tokens, onRemoveToken: props.onRemoveToken })
    );
  });
});
