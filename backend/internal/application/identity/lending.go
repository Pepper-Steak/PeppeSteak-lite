package identity

import (
	"github.com/Pepper-Steak/PeppeSteak/backend/internal/application/actor"
)

// BorrowerKindUser は個人（1人の利用者）の借り手を表す。API と application の DTO で同じ表記を使う。
const BorrowerKindUser = actor.BorrowerKindUser

// BorrowerReference は個人の借り手への参照。
type BorrowerReference = actor.BorrowerReference
