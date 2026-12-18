package actionrequired

import "time"

// Reason is the stable reason code returned by the action list.
type Reason string

const operationTargetKind = "operation"

// Action reasons defined by OpenAPI.
const (
	OperationRetryLimitReached Reason = "operation_retry_limit_reached"
	OperationWaitingForInput   Reason = "operation_waiting_for_input"
	StateDriftUnrecoverable    Reason = "state_drift_unrecoverable"
	ComputeHostUnreachable     Reason = "compute_host_unreachable"
	WorkerStopped              Reason = "worker_stopped"
	SecretExpiring             Reason = "secret_expiring"
	DatacenterFirewallDisabled Reason = "datacenter_firewall_disabled"
	StorageUsageHigh           Reason = "storage_usage_high"
)

// Item is a finding with a stable identity and only displayable information.
type Item struct {
	ID         string
	Reason     Reason
	Summary    string
	Details    string
	TargetKind string
	Target     Reference
	DetectedAt time.Time
}

func newItem(reason Reason, target Reference, detectedAt time.Time) Item {
	id := string(reason)
	if target.ID != "" {
		id += ":" + target.ID
	} else if target.Name != "" {
		id += ":name:" + target.Name
	}

	description := describe(reason)

	return Item{
		ID:         id,
		Reason:     reason,
		Summary:    description.summary,
		Details:    "",
		TargetKind: description.targetKind,
		Target:     target,
		DetectedAt: detectedAt,
	}
}

type itemDescription struct {
	targetKind string
	summary    string
}

func describe(reason Reason) itemDescription {
	switch reason {
	case OperationRetryLimitReached:
		return itemDescription{operationTargetKind, "Operation reached its retry limit"}
	case OperationWaitingForInput:
		return itemDescription{
			operationTargetKind,
			"Operation needs input or configuration changes",
		}
	case StateDriftUnrecoverable:
		return itemDescription{
			"resource",
			"Resource could not be reconciled with its desired state",
		}
	case ComputeHostUnreachable:
		return itemDescription{"compute_host", "Compute host is unreachable"}
	case WorkerStopped:
		return itemDescription{"worker", "Worker has stopped running"}
	case SecretExpiring:
		return itemDescription{"secret", "Secret expiry or rotation is due"}
	case DatacenterFirewallDisabled:
		return itemDescription{"compute_host", "Datacenter firewall is disabled"}
	case StorageUsageHigh:
		return itemDescription{"storage", "Storage usage exceeds 80%"}
	default:
		return itemDescription{targetKind: "", summary: ""}
	}
}
