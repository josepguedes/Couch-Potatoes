import { NavIcon } from '@/components/NavIcons';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n/i18n';
import { useQuestion } from './confirm';

/** Where the questions of `askFirst` appear. */
export function ConfirmHost() {
  const { t } = useI18n();
  const question = useQuestion();
  if (!question) return null;
  // "Ban Ana? The account is deleted…": the question on top, what it means under it.
  const [, ask = question.text, more] = question.text.match(/^(.+?\?)\s+(.+)$/s) ?? [];
  return (
    <Modal key={question.text} label={question.text} onClose={() => question.answer(false)}>
      <span className="bg-danger/15 mb-5 grid size-16 place-items-center rounded-full text-[#ffb4ab]">
        <NavIcon name="warn" className="size-7" />
      </span>
      <p className="text-xl leading-snug font-bold tracking-tight text-balance">{ask}</p>
      {more && <p className="text-muted mt-2 text-sm leading-relaxed text-pretty">{more}</p>}
      <div className="mt-7 grid w-full grid-cols-2 gap-3">
        <Button variant="secondary" autoFocus onClick={() => question.answer(false)}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" onClick={() => question.answer(true)}>
          {question.yes}
        </Button>
      </div>
    </Modal>
  );
}
