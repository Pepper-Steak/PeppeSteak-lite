package lending

// Resources は単位を固定した資源量。生成後に各項目を書き換えることはできない。
type Resources struct {
	cpuCores      int
	memoryMiB     int
	storageGiB    int
	instanceCount int
}

// NewResources は使用量を作る。ゼロを許し、負の値を拒否する。
func NewResources(cpuCores, memoryMiB, storageGiB, instanceCount int) (Resources, error) {
	if cpuCores < 0 || memoryMiB < 0 || storageGiB < 0 || instanceCount < 0 {
		return Resources{}, ErrInvalidResources
	}

	return Resources{
		cpuCores:      cpuCores,
		memoryMiB:     memoryMiB,
		storageGiB:    storageGiB,
		instanceCount: instanceCount,
	}, nil
}

// CPUCores は vCPU 数を返す。
func (r Resources) CPUCores() int { return r.cpuCores }

// MemoryMiB は MiB 単位のメモリ量を返す。
func (r Resources) MemoryMiB() int { return r.memoryMiB }

// StorageGiB は GiB 単位のディスク量を返す。
func (r Resources) StorageGiB() int { return r.storageGiB }

// InstanceCount は VM 数を返す。
func (r Resources) InstanceCount() int { return r.instanceCount }

func (r Resources) validateQuota() error {
	if r.cpuCores < 1 || r.memoryMiB < 1 || r.storageGiB < 1 || r.instanceCount < 1 {
		return ErrInvalidResources
	}

	return nil
}

// within は全項目が上限以下かを返す。上限と等しい項目は範囲内とする。
func (r Resources) within(limits Resources) bool {
	return r.cpuCores <= limits.cpuCores && r.memoryMiB <= limits.memoryMiB &&
		r.storageGiB <= limits.storageGiB && r.instanceCount <= limits.instanceCount
}
