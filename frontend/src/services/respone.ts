import type { UserResponse } from "../interface/UserResponse";

const getObjectByEmail = (data: UserResponse[], email: string | number) : UserResponse | undefined => {
    return data.find((item) => item.email === email);
};

const getObjectById = (data: UserResponse[], id: string | number) : UserResponse | undefined => {
    return data.find((item) => item.id === id);
};

export { getObjectByEmail, getObjectById };