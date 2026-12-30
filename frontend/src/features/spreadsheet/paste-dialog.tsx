import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  createTransactionSchema,
  formatCents,
  parseMoneyToCents,
  parseSpreadsheetDate,
  toISO,
  todayCivil,
  type AccountDto,
  type CreateTransactionInput,
} from '@finace/shared';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

interface Line {
  text: string;
  key: string;
  input?: CreateTransactionInput;
  error?: string;
}

const FIELD = 'h-9 rounded-md border bg-surface px-3 text-sm text-fg';

/** Cria vários lançamentos de uma vez, com conferência antes de gravar. */
export function PasteDialog({ accounts }: { accounts: AccountDto[] }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [accountId, setAccountId] = useState('');
  const [paid, setPaid] = useState(true);
  const [lines, setLines] = useState<Line[]>();
  const [busy, setBusy] = useState(false);

  function review(): void {
    const isCard = accounts.find((a) => a.id === accountId)?.type === 'CREDIT_CARD';
    const rows = text.split(/\r?\n/).filter((row) => row.trim());
    setLines(
      rows.map((row) => {
        // A chave nasce aqui: repetir o envio de uma linha não a duplica.
        const line: Line = { text: row, key: crypto.randomUUID() };
        const [date = '', description = '', value = ''] = row.split(/\t|;/);
        try {
          const cents = parseMoneyToCents(value.trim());
          const parsed = createTransactionSchema.safeParse({
            type: cents < 0 || isCard ? 'EXPENSE' : 'INCOME',
            date: toISO(parseSpreadsheetDate(date.trim(), todayCivil())),
            description: description.trim(),
            amountCents: Math.abs(cents),
            accountId,
            paidAt: paid && !isCard ? new Date().toISOString() : null,
          });
          if (parsed.success) line.input = parsed.data;
          else line.error = 'Falta descrição ou valor';
        } catch {
          line.error = 'Data ou valor não reconhecido';
        }
        return line;
      }),
    );
  }

  async function save(): Promise<void> {
    setBusy(true);
    const failed: Line[] = [];
    for (const line of lines ?? []) {
      if (!line.input) failed.push(line);
      else {
        try {
          await api.transactions.create(line.input, line.key);
        } catch (error) {
          failed.push({ ...line, error: (error as Error).message });
        }
      }
    }
    await queryClient.invalidateQueries();
    setBusy(false);
    // Ficam na tela só as que não entraram.
    setLines(failed.length ? failed : undefined);
    if (!failed.length) {
      setText('');
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Colar várias linhas do Excel
      </Button>
    );
  }

  const ready = lines?.filter((line) => line.input).length ?? 0;

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <p className="text-xs text-fg-muted">
        Copie três colunas, nesta ordem: data, descrição e valor. Valor negativo é gasto, positivo é
        entrada. No cartão, tudo entra como compra.
      </p>
      <textarea
        aria-label="Linhas coladas"
        className="h-28 w-full rounded-md border bg-surface p-2 font-mono text-xs text-fg"
        placeholder={'05/01/2027\tMercado\t-82,50'}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setLines(undefined);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Conta"
          className={FIELD}
          value={accountId}
          onChange={(e) => {
            setAccountId(e.target.value);
            setLines(undefined);
          }}
        >
          <option value="">Em qual conta?</option>
          {accounts
            .filter((a) => !a.archived)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </select>
        <label className="flex items-center gap-2 text-[13px] text-fg-muted">
          <input
            type="checkbox"
            checked={paid}
            onChange={(e) => {
              setPaid(e.target.checked);
              setLines(undefined);
            }}
          />
          Já foram pagos
        </label>
        <Button size="sm" variant="secondary" disabled={!accountId || !text} onClick={review}>
          Conferir
        </Button>
        {ready > 0 && (
          <Button size="sm" loading={busy} onClick={() => void save()}>
            Criar {ready} lançamento(s)
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
          Fechar
        </Button>
      </div>
      {lines && (
        <ul className="max-h-48 overflow-y-auto text-xs">
          {lines.map((line) => (
            <li key={line.key} className={line.error ? 'text-danger' : 'text-fg-muted'}>
              {line.input && !line.error
                ? `${line.input.date.split('-').reverse().join('/')} · ${line.input.description} · ${line.input.type === 'EXPENSE' ? '−' : '+'}${formatCents(line.input.amountCents)}`
                : `${line.text} → ${line.error}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
