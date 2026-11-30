import type { Member } from '../data/types';

interface NamePickerScreenProps {
  members: Member[];
  onSelectMember: (memberId: string) => void;
}

export function NamePickerScreen({ members, onSelectMember }: NamePickerScreenProps) {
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
      </div>
    </div>
  );
}
