package identity

import (
	"context"

	"github.com/Pepper-Steak/PeppeSteak/backend/internal/application/apperror"
	domain "github.com/Pepper-Steak/PeppeSteak/backend/internal/domain/identity"
)

// BorrowerView は呼び出し元が借り手として操作できる対象を表す。Kind は BorrowerKindUser。
type BorrowerView struct {
	Kind        string
	ID          string
	DisplayName string
}

// MeView は Frontend に表示するログイン中の利用者を表す。Borrowers は本人だけを持つ。
type MeView struct {
	ID          string
	DisplayName string
	Role        string
	Borrowers   []BorrowerView
}

// NewMeView は保存済みの利用者から MeView を作る。
func NewMeView(user *domain.User) MeView {
	return MeView{
		ID:          string(user.ID()),
		DisplayName: user.DisplayName(),
		Role:        string(user.Role()),
		Borrowers: []BorrowerView{{
			Kind:        BorrowerKindUser,
			ID:          string(user.ID()),
			DisplayName: user.DisplayName(),
		}},
	}
}

// GetMe は呼び出し元のプロフィールを返す。
func (s *Service) GetMe(ctx context.Context, caller Principal) (MeView, error) {
	user, err := s.loadCaller(ctx, caller)
	if err != nil {
		return MeView{}, err
	}

	return NewMeView(&user), nil
}

// RequireOwner checks the caller's current stored role for a lender-only query.
func (s *Service) RequireOwner(ctx context.Context, caller Principal) error {
	if caller.UserID == "" {
		return apperror.Unauthenticated()
	}

	user, err := s.loadCaller(ctx, caller)
	if err != nil {
		return err
	}

	return requireOwnerRole(user.Role())
}

func requireOwnerRole(role domain.Role) error {
	if role != domain.RoleOwner {
		return apperror.New(
			apperror.KindForbidden,
			apperror.CodeAuthOwnerRequired,
			"owner required",
		)
	}

	return nil
}
