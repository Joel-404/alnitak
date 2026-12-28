import { useNavigate } from 'react-router';
import { Button } from '../ui/button.tsx';
import { Notice } from '../ui/notice.tsx';
import { useSubmit } from '../ui/use-submit.ts';
import { WakingNotice } from '../ui/waking-notice.tsx';
import { AFTER_LOGIN } from './after-login.ts';
import { useSession } from './session.tsx';

export const DemoButton = ({ variant }: { variant?: 'primary' | 'secondary' }) => {
  const { enterDemo } = useSession();
  const { pending, error, submit } = useSubmit();
  const navigate = useNavigate();

  const enter = async () => {
    if (await submit(enterDemo)) {
      navigate(AFTER_LOGIN);
    }
  };

  return (
    <div className="space-y-2">
      <Button variant={variant} onClick={enter} disabled={pending} className="w-full sm:w-auto">
        {pending ? 'Opening the demo…' : 'View demo'}
      </Button>
      <WakingNotice active={pending} />
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
};
