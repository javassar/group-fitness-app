import type { Member } from '../data/types';

interface NamePickerScreenProps {
  members: Member[];
  onSelectMember: (memberId: string) => void;
  onLogOutGroup?: () => void;
}

export function NamePickerScreen({
  members,
  onSelectMember,
  onLogOutGroup,
}: NamePickerScreenProps) {
  return (
    <div className="screen-center">
      <div className="screen-card">
        <h1 className="screen-title">Who are you?</h1>
        <div className="name-picker-list" role="list">
          {members.map((member) => (
            <button
              key={member.id}
              type="button"
              className="btn-name-choice"
              onClick={() => onSelectMember(member.id)}
            >
              {member.name}
            </button>
          ))}
        </div>
        {onLogOutGroup && (
          <div className="name-picker-footer">
            <button
              type="button"
              className="btn-text-link name-picker-logout-btn"
              onClick={onLogOutGroup}
            >
              Log out of group
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
