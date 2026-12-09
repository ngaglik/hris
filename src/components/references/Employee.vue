<template>
    <div>
        <h3>Referensi Pegawai</h3>
        <n-layout>
            <n-layout-content content-style="padding: 24px;">
                <selectTree @update="onOrgSelected" />
            </n-layout-content>
        </n-layout>

        <n-space vertical>
            <n-space horizontal> </n-space>
            <n-space horizontal>
                <n-button type="primary" @click="openAddModal" class="mb-4">
                    Tambah Data
                </n-button>
                <n-button
                    type="success"
                    :loading="exportLoading"
                    @click="handleDownloadExcel"
                >
                    Download Excel
                </n-button>
                <n-input-group>
                    <n-button type="primary" @click="handleInputSearch">
                        Search
                    </n-button>
                    <n-input
                        :style="{ width: '50%' }"
                        v-model:value="inputSearch"
                        @keydown.enter="handleInputSearch"
                    />
                    <n-button type="primary" ghost @click="handleInputSearch">
                        Search
                    </n-button>
                </n-input-group>
                <!-- ✅ FILTER KATEGORI -->
                <n-input-group>
                    <n-button type="primary"> Pilih </n-button>
                    <n-select
                        v-model:value="employeeCategoryFilter"
                        :options="employeeCategoryOptions"
                        placeholder="Filter kategori pegawai"
                        clearable
                        style="width: 220px"
                        @update:value="handleCategoryFilter"
                    />
                </n-input-group>
                <!-- ✅ FILTER PROFESI -->
                <n-input-group>
                    <n-button type="primary">Profesi</n-button>
                    <n-select
                        v-model:value="professionalFilter"
                        :options="professionalOptions"
                        placeholder="Filter profesi"
                        clearable
                        style="width: 220px"
                        @update:value="handleProfessionalFilter"
                    />
                </n-input-group>
                <n-input-group>
                    <n-button type="primary">Status</n-button>

                    <n-select
                        v-model:value="isActiveFilter"
                        :options="statusOptions"
                        placeholder="Filter status"
                        clearable
                        style="width: 180px"
                        @update:value="handleStatusFilter"
                    />
                </n-input-group>
            </n-space>
            <n-space horizontal> </n-space>
            <n-data-table
                :columns="columns"
                :data="tableData"
                :max-height="1000"
                :scroll-x="1800"
            />
            <n-pagination
                v-model:page="current"
                :page-count="Math.ceil(total / pageSize)"
                @update:page="handlePageChange"
            />
        </n-space>
    </div>
    <n-modal
        v-model:show="isPreviewOpen"
        :title="formData.name"
        :style="{ width: '90%' }"
        preset="dialog"
    >
        <n-card title="Profile" style="margin-bottom: 16px">
            <UserProfile
                :personId="formData.person_id"
                :familyId="formData.family_id"
            />
        </n-card>
    </n-modal>
    <n-modal
        v-model:show="isModalOpen"
        :title="isEditMode ? 'Edit Data' : 'Tambah Data'"
        preset="dialog"
        :style="{ width: '600px' }"
    >
        <n-form ref="formRef" :model="formData" :rules="formRules" label-width="100">
            <n-form-item label="Person" path="person_id">
                <n-input-group>
                    <n-button type="primary"> Search </n-button>
                    <n-select
                        :style="{ width: '50%' }"
                        v-model:value="formData.person_id"
                        :options="personOptions"
                        :loading="personLoading"
                        filterable
                        remote
                        clearable
                        placeholder="Cari person..."
                        @search="handleInputSearchPerson"
                        @update:value="handlePersonSelect"
                    />
                    <n-button type="primary" ghost> Search </n-button>
                </n-input-group>
            </n-form-item>
            <n-form-item label="Nama">
                {{ formData.name }}
            </n-form-item>
            <n-form-item label="NIP">
                {{ formData.national_employee_id_number }}
            </n-form-item>
            <n-form-item label="Status">
                <n-switch v-model:value="formData.is_active">
                    <template #checked>Aktif</template>
                    <template #unchecked>Nonaktif</template>
                </n-switch>
            </n-form-item>
            <n-form-item label="Kategori Pegawai" path="employee_category_id">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'employee_category_id' }"
                >
                    <n-select
                        class="grade-search-select"
                        v-model:value="formData.employee_category_id"
                        :options="employeeCategoryOptions"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder="Wajib diisi"
                        @focus="focusedField = 'employee_category_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>

            <n-form-item label="Profesi" path="professional_id">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'professional_id' }"
                >
                    <n-select
                        class="grade-search-select"
                        v-model:value="formData.professional_id"
                        :options="professionalOptions"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder="Wajib diisi"
                        @focus="focusedField = 'professional_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>

            <n-form-item label="Fungsional">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'functional_id' }"
                >
                    <n-select
                        class="grade-search-select"
                        v-model:value="formData.functional_id"
                        :options="functionalOptions"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder=""
                        @focus="focusedField = 'functional_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>

            <n-form-item label="Grade">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'grade_id' }"
                >
                    <n-select
                        ref="gradeSelectRef"
                        class="grade-search-select"
                        v-model:value="formData.grade_id"
                        :options="gradeOptions"
                        :loading="gradeLoading"
                        :filter="filterGradeOption"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder="Cari Kode / Nama Grade"
                        @focus="focusedField = 'grade_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>

            <n-form-item label="Unit Kerja" path="organization_id">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'organization_id' }"
                >
                    <n-select
                        class="grade-search-select"
                        v-model:value="formData.organization_id"
                        :options="organizationOptions"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder="Wajib diisi"
                        @update:value="onOrganizationChange"
                        @focus="focusedField = 'organization_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>

            <n-form-item label="Jabatan">
                <div
                    class="grade-search-box"
                    :class="{ 'is-focused': focusedField === 'position_id' }"
                >
                    <n-select
                        class="grade-search-select"
                        v-model:value="formData.position_id"
                        :options="positionOptions"
                        :consistent-menu-width="false"
                        :bordered="false"
                        show-on-focus
                        filterable
                        clearable
                        placeholder=""
                        @focus="focusedField = 'position_id'"
                        @blur="focusedField = null"
                    />
                </div>
            </n-form-item>
            <n-form-item label="Tags" path="tags">
                <n-select
                    v-model:value="formData.tags"
                    :options="tagOptions"
                    multiple
                    filterable
                    clearable
                    tag
                    placeholder="Wajib diisi"
                />
            </n-form-item>
        </n-form>
        <n-space horizontal>
            <n-button @click="closeModal">Batal</n-button>
            <n-button type="primary" @click="submitForm">
                {{ isEditMode ? "Simpan Perubahan" : "Tambah" }}
            </n-button>
        </n-space>
    </n-modal>
</template>
<script src="./Employee.ts" />
<style scoped>
.grade-search-box {
    display: flex;
    align-items: center;
    width: 100%;
    background-color: #ffffff;
    border: 1px solid #e0e0e6;
    border-radius: 9999px;
    box-shadow: none;
    transition: border-color 0.2s ease;
}

.grade-search-box:hover,
.grade-search-box.is-focused {
    border-color: #18a058;
    box-shadow: none;
}

.grade-search-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding-left: 14px;
    color: #9ca3af;
    cursor: text;
    flex-shrink: 0;
}

.grade-search-select {
    flex: 1;
    min-width: 0;
}

.grade-search-select :deep(.n-base-selection),
.grade-search-select :deep(.n-base-selection-label) {
    background-color: transparent !important;
    box-shadow: none !important;
}

.grade-search-select :deep(.n-base-selection__border),
.grade-search-select :deep(.n-base-selection__state-border) {
    display: none !important;
}

.grade-search-divider {
    width: 1px;
    height: 18px;
    background-color: #e5e7eb;
    flex-shrink: 0;
}

.grade-search-btn {
    border: none;
    background: transparent;
    color: #18a058;
    font-weight: 500;
    font-size: 14px;
    padding: 0 16px;
    height: 34px;
    cursor: pointer;
    flex-shrink: 0;
    border-radius: 0 9999px 9999px 0;
    transition: background-color 0.15s ease, color 0.15s ease;
}

.grade-search-btn:hover {
    background-color: rgba(24, 160, 88, 0.06);
    color: #0e7a43;
}
</style>
